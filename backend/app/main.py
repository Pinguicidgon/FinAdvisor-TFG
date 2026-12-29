# Define la API de FinAdvisor: estado del sistema, análisis, historial y ayuda contextual.

import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, engine
from app.models import PlanRecord
from app.schemas import FinancialProfileInput, PlanResult, StoredPlan, SystemStatus
from app.services.explanation import get_ollama_status
from app.services.planner import create_plan
from app.services.guidance import GuidanceRequest, GuidanceResponse, explain_guidance
from app.services.result_guidance import ResultGuidanceRequest, ResultGuidanceResponse, explain_result_guidance


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="FinAdvisor API",
    version="1.0.3",
    description="API académica para evaluación financiera, perfil de riesgo, proyección y explicación con LLM local.",
    lifespan=lifespan,
)
origins = os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in origins],
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@app.get("/health")
def healthcheck() -> dict[str, str]:
    return {"status": "ok", "version": app.version}


@app.get("/api/v1/system/status", response_model=SystemStatus)
def system_status(db: Session = Depends(get_db)) -> SystemStatus:
    database_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        database_status = "error"
    ollama_status, model = get_ollama_status()
    return SystemStatus(api="ok", database=database_status, ollama=ollama_status, model=model)


@app.post("/api/v1/guidance", response_model=GuidanceResponse)
def guidance(query: GuidanceRequest) -> GuidanceResponse:
    return explain_guidance(query)


# Solicita una explicación contextual independiente del cálculo y del guardado del plan.
@app.post("/api/v1/guidance/result", response_model=ResultGuidanceResponse)
def result_guidance(query: ResultGuidanceRequest) -> ResultGuidanceResponse:
    return explain_result_guidance(query)


# Calcula el escenario y, si el usuario lo solicita, guarda la entrada junto al resultado.
@app.post("/api/v1/plans", response_model=PlanResult, status_code=status.HTTP_201_CREATED)
def generate_plan(payload: FinancialProfileInput, db: Session = Depends(get_db)) -> PlanResult:
    result = create_plan(payload)
    if payload.save_result:
        record = PlanRecord(
            objective=payload.objective,
            input_data=payload.model_dump(exclude={"save_result"}),
            result_data=result.model_dump(mode="json"),
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        result.plan_id = record.id
        result.created_at = record.created_at
        record.result_data = result.model_dump(mode="json")
        db.commit()
    return result


# Devuelve los escenarios almacenados con sus datos de entrada originales.
@app.get("/api/v1/plans", response_model=list[StoredPlan])
def list_plans(limit: int = 6, db: Session = Depends(get_db)) -> list[StoredPlan]:
    limit = max(1, min(limit, 20))
    records = db.scalars(select(PlanRecord).order_by(PlanRecord.created_at.desc(), PlanRecord.id.desc()).limit(limit)).all()
    plans: list[StoredPlan] = []
    for record in records:
        try:
            result = PlanResult.model_validate(record.result_data)
        except ValueError:
            continue
        # Recupera el cuestionario guardado sin recalcular el escenario original.
        try:
            input_data = FinancialProfileInput.model_validate(record.input_data)
        except ValidationError:
            input_data = None
        result.plan_id = record.id
        result.created_at = record.created_at
        plans.append(StoredPlan(
            id=record.id,
            objective=record.objective,
            created_at=record.created_at,
            result=result,
            input_data=input_data,
        ))
    return plans


@app.delete("/api/v1/plans/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_plan(plan_id: int, db: Session = Depends(get_db)) -> Response:
    record = db.get(PlanRecord, plan_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Escenario no encontrado")
    db.delete(record)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
