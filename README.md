# FinAdvisor

Prototipo académico de educación financiera con datos bancarios simulados, cálculos deterministas y explicaciones mediante un modelo de lenguaje local. No se conecta a entidades bancarias, no ejecuta operaciones ni sustituye el asesoramiento profesional.

## Inicio rápido

Requisitos: Docker Desktop con Docker Compose.

```powershell
docker compose up --build -d
docker compose exec ollama ollama pull llama3.2:3b
```

El segundo comando solo es necesario cuando el modelo aún no está descargado.

- Aplicación: http://localhost:5173
- API: http://localhost:8000/docs
- Estado: http://localhost:8000/health

Para detener el entorno conservando los escenarios y el modelo:

```powershell
docker compose down
```

No uses `docker compose down -v` si quieres conservar esos datos.

## Estructura

- `backend/app/domain/`: motor financiero.
- `backend/app/services/`: planificación, explicación y asistencia contextual.
- `backend/tests/`: pruebas automatizadas.
- `backend/scripts/evaluate_llm.py`: evaluación reproducible del LLM.
- `frontend/src/`: portal bancario, asesor, historial y ayuda mediante preguntas frecuentes dentro de Asesor IA.
- `docker-compose.yml`: FastAPI, React/Nginx, PostgreSQL y Ollama.

## Entorno bancario y arquitectura

El portal mantiene los siete apartados Inicio, Cuentas, Movimientos, Inversiones, Asesor IA, Historial y Perfil. Las preguntas frecuentes se abren desde Asesor IA como ayuda complementaria.

React presenta la información y envía el cuestionario a FastAPI. El motor Python calcula el diagnóstico, la asignación y las proyecciones; Ollama redacta las cinco secciones explicativas y PostgreSQL conserva los escenarios seleccionados. Las explicaciones se validan y existe un respaldo determinista. Docker Compose coordina los cuatro servicios.

## Historial

Un escenario conserva el cuestionario original y el resultado. Abrirlo no recalcula sus cifras ni regenera la explicación original. Modificar los datos permite generar otro análisis; el registro original permanece intacto. La interfaz presenta los motivos y posibles cambios hipotéticos a partir de ese resultado. La ayuda contextual personalizada solicita a Ollama una reformulación cualitativa mediante una petición separada (sin enviar importes ni texto libre del usuario). Si no está disponible o no supera los controles, se mantienen las explicaciones de respaldo. Los importes y el diagnóstico permanecen intactos; esta consulta complementaria no forma parte del experimento original del endpoint de análisis.

## Pruebas y compilación

Se conservan las 17 pruebas originales del backend (11 de dominio, 2 de API y 4 de explicaciones).

```powershell
python -m pip install -r backend/requirements.txt
python -m unittest discover backend/tests -v
cd frontend
npm ci
npm run build
cd ..
```

Con la aplicación iniciada, la evaluación experimental puede repetirse con:

```powershell
python backend/scripts/evaluate_llm.py --runs 3 --output nueva_evaluacion.csv
```

`evaluation_results.csv` conserva la evidencia original del experimento de la memoria; no representa una nueva ejecución de esta versión.

La metodología, arquitectura detallada, justificación de parámetros y resultados de investigación se desarrollan en la memoria del TFG.
