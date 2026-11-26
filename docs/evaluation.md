# Plan de evaluación

## Preguntas de investigación

1. ¿El motor produce resultados coherentes y reproducibles ante perfiles distintos?
2. ¿La explicación del LLM conserva la información calculada sin inventar cifras?
3. ¿El respaldo determinista mantiene el servicio cuando el modelo no está disponible?
4. ¿La interfaz permite comprender la relación entre situación, riesgo y proyección?

## Métricas

| Área | Métrica | Criterio de aceptación |
| --- | --- | --- |
| Dominio | Pesos de asignación | Suma igual a 100 % |
| Dominio | Restricción de liquidez | Bloqueo con menos de tres meses |
| Dominio | Capacidad frente a tolerancia | Riesgo final no supera la menor |
| Dominio | Caída máxima declarada | La caída orientativa no supera el límite seleccionado |
| Proyección | Orden de escenarios | Prudente ≤ central ≤ favorable |
| LLM | Formato válido | Cinco secciones JSON |
| LLM | Fidelidad numérica | Cero cifras generadas por el LLM |
| Disponibilidad | Respaldo | Resultado completo sin Ollama |
| Rendimiento | Latencia | Mediana y percentil 95 por entorno |
| Usabilidad | Comprensión | Cuestionario breve posterior a la tarea |

## Casos de prueba funcional

1. Perfil sano, estable y de horizonte largo.
2. Fondo de emergencia insuficiente.
3. Aportación mensual superior al excedente.
4. Alta tolerancia con baja capacidad financiera.
5. Horizonte corto con conocimientos avanzados.
6. Deuda mensual elevada.
7. Objetivo alcanzable en el escenario central.
8. Objetivo por encima de la proyección favorable.

## Experimento del LLM

Ejecutar cada caso diez veces con temperatura baja. Registrar fuente, latencia, formato válido y aceptación por el validador. Comparar la claridad del texto local con el respaldo determinista mediante una escala Likert de uno a cinco, sin evaluar la conveniencia financiera de la asignación.

Con la aplicación iniciada, el script incluido automatiza los casos y genera un CSV compatible con Excel:

```bash
python backend/scripts/evaluate_llm.py --runs 10 --output evaluation_results.csv
```

## Evidencias para la memoria

- Salida de las pruebas automatizadas.
- Capturas de un caso sano y un caso bloqueado.
- Captura del estado del modelo local.
- Tabla de latencias y tasa de aceptación del LLM.
- Resultado del cuestionario de comprensión.
- Diagrama de arquitectura y tabla de limitaciones.
