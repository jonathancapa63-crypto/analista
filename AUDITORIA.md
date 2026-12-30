# Auditoría del robot analista · noviembre 2026 (v26)

## Cómo se midió
- **1.168 partidos reales** jugados entre septiembre y noviembre de 2026 en 13 competiciones: Premier League, LaLiga, Serie A, Bundesliga, Ligue 1, Portugal, Países Bajos, Argentina, Brasil, Chile, Liga MX, MLS y Champions League.
- Para cada partido se armaron los datos **con la información que existía antes del partido**, igual que en la app. Así no hay trampa: el robot nunca ve el resultado que va a pronosticar.
- El robot se evaluó en orden de fecha y aprendiendo cada 40 partidos, como lo hace en la app (`tests/backtest.js`).
- Los valores de fábrica se ajustaron solo con septiembre y octubre (700 partidos). Después se validaron con 468 partidos posteriores.

## Precisión medida (v25)

| | Prometido | Real |
|---|---|---|
| Jugadas recomendadas, confianza media (60–69%) | 67% | 68% |
| Jugadas recomendadas, confianza alta (70–79%) | 76% | 75% |
| Jugadas recomendadas, 80% o más | 81% | 81% |
| **Todas las jugadas recomendadas** | **≈77%** | **74,9% (6.958 de 9.291)** |

Acierto real por tipo de jugada: tarjetas 79%, goles 78%, resultado al descanso 77%, tiros a puerta 77%, córners 76%, goles del 2º tiempo 73%, goles del 1er tiempo 71% y remates 68%.

**Conclusión:** la confianza que muestra el robot es honesta. Cuando dice 75%, acierta alrededor de 75%.

## Errores encontrados y corregidos
1. **Alargue y penales.** ESPN entrega el marcador con el alargue incluido. El robot evaluaba las jugadas con goles de 120 minutos y aprendía mal. Ahora usa el marcador de 90 minutos, sacado de la cronología de goles. Si no hay cronología, no evalúa ese partido. En la forma reciente de los equipos tampoco cuenta los goles ni las estadísticas del alargue.
2. **Partidos suspendidos o cancelados.** Quedaban pendientes para siempre. Ahora el robot los quita del historial.
3. **Pronóstico duplicado.** Un partido guardado por el robot automático podía guardarse otra vez a mano, y entonces se aprendía dos veces. Ahora se reconoce por su número de partido en ESPN.
4. **Error al abrir un análisis desde las recomendaciones.** Una tabla plegable de la sección Robot rompía el formulario. Corregido.
5. **0-0 sin estadísticas.** Se tomaba como un partido con datos completos y sesgaba "marcó primero" y "ganaba al descanso". Corregido.
6. **Error de orden de carga** al iniciar la app (el robot automático aún no estaba listo). Corregido.

## Mejoras del modelo (validadas con partidos que el robot no había visto)
- **Valores de fábrica ajustados:** más peso al xG estimado con tiros a puerta (0,60 → 0,85), ventaja de localía 1,25, forma (puntos) 0,45, historial de resultados 0,12, y un 43% de los goles en el primer tiempo.
- **Dispersión real** de remates (1,9), tiros a puerta (1,4), córners (1,45) y tarjetas (1,1). Antes el robot creía que estas estadísticas variaban menos de lo que realmente varían.
- **Tarjetas:** ahora también cuenta las tarjetas que cada equipo provoca en sus rivales.
- **Probado y descartado:** cruzar lo que genera cada equipo con lo que concede su rival en córners, remates y tiros a puerta. Con muestras de 10 partidos agrega ruido y no mejora.
- **Resultado en noviembre:** el pronóstico 1X2 mejora (logloss de 1,0107 a 1,0015, menor es mejor) y las jugadas recomendadas suben de 74,3% a 74,4–74,8%.

## v26: más información de ESPN
ESPN guarda las **cuotas de cierre** de DraftKings de los partidos ya jugados: ganador del partido y línea de más/menos goles. Se consiguieron para 1.156 de los 1.168 partidos, y eso permitió medir y entrenar con el mercado.

**Lo que se agregó:**
- **Goles que espera la casa.** De la línea de más/menos y las cuotas 1X2 se calculan los goles esperados de cada equipo. Se mezclan con los del modelo, con peso aprendido (de fábrica 80%). Afecta a todas las jugadas de goles: total, por equipo, 1er y 2º tiempo, ambos marcan y resultado al descanso.
- **Más peso a las cuotas 1X2** (de fábrica 70%, con tope de 95%).
- **Datos extra que no se perdían antes:** faltas cometidas y recibidas, posesión, y lo que concede el rival. Además, el análisis individual ya no los borra al pasar por el formulario.

**Resultado en noviembre** (partidos que no se usaron para ajustar):

| | v25 | v26 |
|---|---|---|
| Jugadas recomendadas | 74,4% | **76,2%** |
| Ganador del partido (logloss; menor es mejor) | 1,0015 | **0,9329**, mejor que la casa sola (0,9343) |
| Acierto del favorito | 50,9% | **57,7%** |

Calibración de las jugadas recomendadas: confianza media promete 67,7% y acierta 66,4%; alta promete 75,9% y acierta 76,7%; 80% o más promete 81,7% y acierta 80,0%.

**Probado y descartado** (empeoraban la precisión):
- Usar las faltas para predecir tarjetas.
- Usar solo los partidos de local del local y solo los de visita del visitante.

## Límites que conviene conocer
- **Remates** es el mercado más débil (68%). Su confianza aprendida lo corrige solo con el tiempo.
- **Sin información de equipo:** ESPN no entrega xG real ni lesiones, y las alineaciones solo aparecen poco antes del partido. Las cuotas de la casa, que el robot usa, ya incluyen esa información.
- **Partido vs. jugada:** con cuotas, el favorito acierta alrededor del 58% de las veces. Lo fuerte del robot son las líneas de más/menos.
- **Sin cuotas no hay mejora de goles:** ligas o partidos donde ESPN no publica cuotas usan solo el modelo estadístico, que es menos preciso.
- **Memoria:** guarda hasta 1.800 pronósticos. Al llenarse, borra los más antiguos.

## Pruebas automáticas
```
node tests/add-odds.js e.json s.json  # agrega las cuotas de cierre de ESPN al conjunto
node tests/unit.js            # 17 pruebas del motor y de los datos (incluye validar los 1.168 partidos)
node tests/build-dataset.js   # descarga y arma el conjunto de partidos (queda en caché)
node tests/backtest.js        # precisión y calibración, aprendiendo como en la app
node tests/e2e.js             # prueba de punta a punta en el navegador (12 pasos)
```

## Auditoría v35 (diciembre 2026, con 703 partidos del usuario)
- **"Equipos que conozco" mostraba solo 40:** era un tope de pantalla, no de memoria. Lo mismo pasaba con las competiciones (30), las ligas (40) y el informe (80). Ahora se muestran todos, con un buscador de equipos, y el informe indica el total.
- **Capacidad de memoria:** a unos 25 pronósticos por día, la memoria de 1.800 se habría llenado en unas 6 semanas y el robot habría empezado a borrar lo aprendido de los equipos. Se subió a **2.800**, el máximo que cabe en la nube de Telegram (unos 3 partidos por espacio, 1.024 espacios).
- **Copia en el celular:** antes se guardaba sin comprimir y no habría cabido con miles de partidos. Ahora se comprime por semanas: 3.500 partidos ocupan 1,9 MB y cada guardado tarda unos 45 ms, porque solo se recomprime la semana que cambió.
- **Prueba de navegador:** usaba un partido de hace más de 30 días, la ventana en que el robot revisa resultados. Ahora busca sola un partido terminado reciente.
- **Precisión con los datos del usuario:** 75% de acierto en las jugadas recomendadas (3.976 de 5.312), con la confianza calibrada (promete 76%+ y acierta 79%; promete 68–76% y acierta 74%).

## Auditoría v36 (diciembre 2026, 1.635 partidos de prueba + 1.004 del usuario)
Se midieron sesgos nuevos: más vs. menos, local vs. visitante, empates, memoria por equipo y estabilidad del aprendizaje.
- **Sesgo de localía en estadísticas (corregido).** El robot subestimaba lo que hace el local y sobrestimaba lo que hace el visitante:
  - remates, tiros a puerta y córners: el local hacía 4–8% más de lo proyectado y el visitante 5–9% menos;
  - tarjetas: al revés, el visitante recibía 6–9% más.

  Resultado: las jugadas del visitante acertaban 72,5% cuando prometían 75,6%, y las del local 78,2% cuando prometían 76,4%. Se agregó un factor de localía por estadística, medido y luego aprendido con los resultados. Ahora el visitante acierta 74,8% contra 75,1% prometido y el local 78,3% contra 76,5%, sin desvíos significativos por estadística.
- **Memoria por equipo en tarjetas (quitada).** Empeoraba la predicción (logloss 0,6067 frente a 0,6029 sin ella), porque las tarjetas dependen del árbitro y del partido. Se mantiene para remates, tiros a puerta y córners, donde sí ayuda.
- **Empates:** el robot pronostica 23,5% y hubo 22,3%. Sin sesgo.
- **Aprendizaje:** hacerlo más prudente (prior ×4 y ×8) no mejora. Los pesos cambian entre informes, pero la precisión se mantiene.
- **Informe:**
  - nueva comparación del robot contra la casa con cuotas, y de empates pronosticados contra reales;
  - los equipos con el mismo nombre se distinguen por su competición, por ejemplo Liverpool (Inglaterra) y Liverpool (Uruguay · Primera).
- **Resultado en los 735 partidos más recientes:** jugadas recomendadas de 75,5% a **76,1%**. Mejoran las líneas de tiros a puerta (0,6521 → 0,6472), córners (0,6641 → 0,6566) y tarjetas (0,6114 → 0,6029).

## v37: memoria de local y visita por equipo
Cada equipo guarda además cómo rinde **en casa** y **fuera**: goles a favor y en contra, remates y tiros a puerta, siempre frente a lo proyectado. Esta memoria parte de su valor general y solo se separa de él cuando el equipo junta suficientes partidos en esa condición.

**Freno elegido:** se probaron frenos de 6, 12, 25, 40 y 80 goles en dos ventanas (1.335 y 735 partidos).
- Con freno débil empeora: las jugadas recomendadas bajan de 76,1% a 75,4%.
- Con freno 40, y sin aplicarla a córners ni tarjetas (donde empeoraba), mejora un poco en las dos ventanas:
  - goles 0,5918 → 0,5917 y 0,5960 → 0,5958;
  - remates 0,6855 → 0,6842 y 0,6864 → 0,6848;
  - tiros a puerta 0,6494 → 0,6487 y 0,6472 → 0,6468;
  - jugadas recomendadas 75,9% → 76,0% y 76,1% → 76,2%.

**Dónde verlo:** en Robot → Equipos que conozco, y en la sección 7 del informe ("casa x/x (partidos) · fuera x/x (partidos)").

## v38: pronósticos sin cuotas

**Hallazgo (a partir del informe v37):** algunos partidos tenían probabilidades extremas que la casa no respaldaba. Ejemplos:

| Partido | Robot | Casa (DraftKings, cierre) |
|---|---|---|
| Reading–Peterborough | 85% local | 62% |
| Bristol City–Stoke | 70% visita | 42% |

Causa: esos pronósticos se guardaron cuando ESPN aún no publicaba cuotas (las publica de 2 a 4 días antes, y en ligas menores a veces más tarde), y nunca se rehicieron. Sin cuotas, el robot (que aprendió sus pesos junto a las cuotas) queda demasiado seguro. En la prueba con 735 partidos quitándoles las cuotas:
- 1X2: log 1,0241 frente a 1,0132 del modelo de fábrica.
- Cuando decía 80% o más, acertaba 62%.

Este caso explica también por qué, en el informe, el tramo de 60–70% acertaba 60% y por qué el robot quedaba levemente detrás de la casa.

**Cambios:**
- **Refresco automático:** un pronóstico pendiente guardado sin cuotas se rehace solo con las cuotas en cuanto ESPN las publica, siempre antes del inicio (al abrir la app; queda marcado `oddsLate`).
- **Sin cuotas:**
  - el 1X2 usa el modelo de fábrica, el mejor en ese caso (log 1,0132);
  - las jugadas rebajan su confianza (0,5 + (p − 0,5) × 0,9). La calibración pasó de 82% prometido → 80% real a 75% → 77% y 67% → 66%.
- **Con cuotas no cambia nada:** log 0,9600, igual a la casa (0,9601), y jugadas recomendadas 76,2%.
- **Informe:**
  - la calibración por localía ya no aparece como `null`;
  - nueva línea "Jugadas recomendadas según cuotas", que separa los partidos con cuotas de los partidos sin cuotas.

**Pruebas:**
- unitarias 26/26 (nueva: sin cuotas);
- e2e 15/15 (nueva: un pronóstico sin cuotas se rehace cuando aparecen);
- aviso diario: ejecución de prueba correcta.
