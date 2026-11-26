# Arquitectura

```mermaid
flowchart TD
    U[Usuario] --> F[React + Nginx]
    F --> A[FastAPI]
    A --> V[Validación Pydantic]
    V --> D[Motor determinista]
    D --> H[Salud financiera]
    D --> R[Perfil de riesgo]
    D --> P[Asignación y proyección]
    D --> DB[(PostgreSQL)]
    D --> L[Ollama · Llama 3.2]
    L --> G[Validador de fidelidad]
    G --> A
```

## Componentes

| Componente | Responsabilidad | Tecnología |
| --- | --- | --- |
| Interfaz | Captura, ayuda, validación básica y visualización | React, TypeScript |
| API | Contrato, orquestación, persistencia y estado | FastAPI, Pydantic |
| Dominio | Cálculos puros y reproducibles | Python |
| Persistencia | Escenarios guardados localmente | PostgreSQL |
| Explicación | Conversión de hechos cualitativos a lenguaje claro | Ollama, Llama 3.2 3B |
| Despliegue | Aislamiento y reproducción del entorno | Docker Compose, Nginx |

## Frontera de confianza del LLM

El LLM no calcula puntuaciones, porcentajes, importes, perfiles ni proyecciones. Recibe hechos cualitativos derivados del motor y devuelve cinco secciones en JSON. La API aplica cuatro controles antes de aceptar el texto:

1. JSON válido.
2. Presencia de todas las secciones esperadas.
3. Longitud mínima y máxima.
4. Ausencia de dígitos y símbolos monetarios.

Si falla cualquier control, se utiliza la explicación determinista. Esto permite comparar disponibilidad, fidelidad y latencia sin comprometer los resultados numéricos.

## Flujo de una solicitud

1. Pydantic valida rangos y coherencia entre ahorro e inversión inicial.
2. El dominio calcula la salud financiera usando el ahorro restante tras la inversión.
3. Capacidad y tolerancia se calculan de forma independiente; el perfil final usa la menor.
4. La asignación por clases de activos se obtiene mediante una tabla explícita.
5. La proyección aplica tres hipótesis, aportaciones mensuales e inflación.
6. Ollama genera una explicación cualitativa que la API valida.
7. El resultado se guarda solo si el usuario mantiene marcada la opción correspondiente.
