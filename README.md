# FinAdvisor

FinAdvisor es un prototipo académico de banca personal con un asesor financiero explicable. La aplicación presenta cuentas, movimientos e inversiones simuladas y utiliza esos datos como contexto para generar un diagnóstico financiero, un perfil de riesgo y una proyección por escenarios.

El proyecto combina cálculos deterministas con un LLM open source ejecutado en local. El motor financiero conserva el control de todas las cifras y el modelo de lenguaje se limita a transformar resultados validados en una explicación comprensible.

> Los productos, saldos, movimientos y rentabilidades mostrados son ficticios. FinAdvisor no se conecta a entidades bancarias, no ejecuta operaciones y no sustituye el asesoramiento profesional.

## Recorrido de la aplicación

| Sección | Función |
| --- | --- |
| **Inicio** | Resume patrimonio, ingresos, gastos, ahorro, productos y últimos movimientos. |
| **Cuentas** | Presenta dos cuentas simuladas y calcula la liquidez disponible. |
| **Movimientos** | Muestra operaciones ficticias y permite filtrarlas por categoría. |
| **Inversiones** | Representa una cartera educativa por clases de activo. |
| **Asesor IA** | Recoge la situación del usuario y genera el diagnóstico completo. |
| **Historial** | Recupera o elimina análisis almacenados en PostgreSQL. |
| **Perfil** | Explica los datos simulados, la privacidad y la arquitectura del sistema. |

## Componentes técnicos

### Portal bancario — React y TypeScript

`frontend/src/BankApp.tsx` contiene la navegación y las pantallas bancarias. Los datos de cuentas y movimientos son demostrativos y permanecen separados de cualquier entidad real.

### Asesor financiero — React y TypeScript

`frontend/src/App.tsx` contiene el cuestionario, la presentación del diagnóstico, las proyecciones, la explicación generada y la gestión de escenarios guardados.

### API — FastAPI

`backend/app/main.py` expone los endpoints que reciben el cuestionario, generan planes, consultan el estado de los servicios y gestionan el historial.

### Motor financiero determinista

`backend/app/domain/` contiene reglas puras y reproducibles:

- `health.py`: tasa de ahorro, deuda, excedente y fondo de emergencia.
- `risk.py`: capacidad financiera, tolerancia declarada y perfil final.
- `allocation.py`: distribución educativa por clases de activos.
- `projection.py`: escenarios prudente, central y favorable ajustados por inflación.

### Orquestación y explicación

`backend/app/services/` coordina los cálculos y la explicación:

- `planner.py` construye el plan completo a partir del cuestionario.
- `explanation.py` solicita al LLM una explicación estructurada y valida la respuesta.
- Si Ollama no está disponible o la respuesta no supera la validación, se utiliza una explicación determinista.

### LLM local — Ollama

El modelo `llama3.2:3b` se ejecuta en el servidor local. Recibe conclusiones cualitativas ya calculadas y no puede modificar puntuaciones, importes, porcentajes ni proyecciones.

### Persistencia — PostgreSQL

Los escenarios se guardan únicamente cuando el usuario marca la opción correspondiente. PostgreSQL se ejecuta en Docker y permite consultar, recuperar y eliminar análisis.

### Contenedores — Docker Compose

`docker-compose.yml` coordina cuatro servicios:

| Servicio | Responsabilidad |
| --- | --- |
| `frontend` | Compila React y sirve la interfaz con Nginx. |
| `backend` | Ejecuta la API FastAPI y el motor financiero. |
| `db` | Mantiene los escenarios guardados en PostgreSQL. |
| `ollama` | Ejecuta el LLM open source en local. |

## Flujo de un análisis

1. El usuario revisa o modifica los datos precargados del entorno bancario simulado.
2. El frontend envía el cuestionario a la API.
3. El motor valida la entrada y calcula salud financiera, riesgo, distribución y proyecciones.
4. Ollama convierte las conclusiones calculadas en lenguaje claro.
5. El backend valida la estructura de la explicación y devuelve el plan completo.
6. Si se solicita, el escenario se almacena en PostgreSQL.

## Puesta en marcha

Requisitos: Docker Desktop con Docker Compose y espacio suficiente en el disco donde esté almacenada la distribución de Docker.

Desde PowerShell, dentro de la carpeta del proyecto:

```powershell
docker compose up --build -d
docker compose exec ollama ollama pull llama3.2:3b
```

El segundo comando solo es necesario la primera vez o si el volumen del modelo se ha eliminado.

Direcciones disponibles:

- Aplicación: <http://localhost:5173>
- Documentación de la API: <http://localhost:8000/docs>
- Salud del backend: <http://localhost:8000/health>

Para detener la aplicación sin borrar datos ni el modelo:

```powershell
docker compose down
```

No utilices `docker compose down -v` salvo que quieras eliminar deliberadamente los volúmenes.

## Verificación

Pruebas del backend:

```powershell
python -m unittest discover backend/tests -v
```

Compilación del frontend:

```powershell
cd frontend
npm ci
npm run build
```

Comprobación de los contenedores:

```powershell
docker compose ps
```

## Estructura del repositorio

```text
finadvisor-tfg/
├── backend/
│   ├── app/domain/       # Reglas financieras reproducibles
│   ├── app/services/     # Planificador y explicación con Ollama
│   ├── scripts/          # Evaluación del comportamiento del LLM
│   └── tests/            # Pruebas automatizadas
├── frontend/
│   └── src/
│       ├── BankApp.tsx   # Portal bancario y navegación
│       ├── App.tsx       # Asesor financiero e historial
│       └── styles.css    # Sistema visual responsive
├── docs/                 # Documentación técnica para la memoria
├── docker-compose.yml    # Entorno reproducible
├── .env.example          # Variables configurables
└── README.md             # Explicación general del proyecto
```

## Documentación técnica

- [Arquitectura](docs/architecture.md)
- [Metodología financiera](docs/methodology.md)
- [Plan de evaluación](docs/evaluation.md)
- [Diccionario de datos](docs/data-dictionary.md)

## Decisiones de diseño

- Las cifras proceden siempre del motor determinista.
- El perfil final queda limitado por la capacidad financiera y la pérdida máxima declarada.
- Las proyecciones son hipótesis educativas, no predicciones.
- La aplicación puede seguir funcionando sin el LLM mediante un respaldo determinista.
- El estado del modelo y de la base de datos se muestra en la interfaz.
- Los datos bancarios visibles son simulados y están identificados como demostración.

## Alcance académico

El valor técnico del proyecto se centra en la combinación de arquitectura reproducible, perfilado financiero, simulación de escenarios, persistencia local y generación de explicaciones mediante un LLM open source desplegado en el propio servidor.
