/* =============================================================================
   Descripciones de las clases climáticas Köppen-Geiger (criterios de Beck et al. 2018/2023)
   y de los escenarios SSP. Usado por app.js.
   Notación: Tfrío = temperatura media del mes más frío; Tcálido = del mes más cálido;
   Pseco = precipitación del mes más seco; PA = precipitación anual; Pumbral = umbral de aridez.
   ============================================================================= */
window.KG = (() => {
"use strict";

const groups = {
  A: { desc: "Climas cálidos todo el año: ningún mes tiene una temperatura media inferior a 18 °C. Lo que los diferencia es cuánto y cuándo llueve.",
       crit: "Tfrío ≥ 18 °C (y no es árido).",
       sa: "Cuenca amazónica, Orinoquía, Guayanas, costa caribe y del Pacífico colombiano, Cerrado brasileño." },
  B: { desc: "Climas secos: la evaporación potencial supera a la precipitación. Se definen por la falta de agua, no por la temperatura.",
       crit: "PA < 10 × Pumbral (umbral que depende de la temperatura media anual y de la estacionalidad de las lluvias).",
       sa: "Desierto de Atacama y costa peruana, Puna y Altiplano seco, Monte y Patagonia argentina, Chaco seco, Sertão del nordeste de Brasil, La Guajira." },
  C: { desc: "Climas templados o mesotérmicos: inviernos suaves (el mes más frío sobre 0 °C pero bajo 18 °C) y al menos un mes cálido.",
       crit: "Tcálido > 10 °C y 0 °C < Tfrío < 18 °C.",
       sa: "Chile central y sur, Pampa húmeda, Uruguay, sur y sudeste de Brasil, valles andinos de altura media." },
  D: { desc: "Climas fríos o continentales: inviernos con el mes más frío bajo 0 °C y veranos con al menos un mes sobre 10 °C.",
       crit: "Tcálido > 10 °C y Tfrío ≤ 0 °C.",
       sa: "Muy escasos en Sudamérica, porque no hay grandes masas continentales en latitudes altas: solo aparecen en la alta cordillera de los Andes del sur." },
  E: { desc: "Climas polares y de alta montaña: ningún mes supera los 10 °C de media, por lo que no crecen árboles.",
       crit: "Tcálido ≤ 10 °C.",
       sa: "Altiplano y alta cordillera andina, campos de hielo patagónicos, Tierra del Fuego e islas australes." },
};

/* Claves para leer el código */
const letters = [
  ["1ª letra (grupo)", "A tropical · B árido · C templado · D frío continental · E polar"],
  ["2ª letra (lluvias)", "f sin estación seca · s verano seco · w invierno seco · m monzónico · W desierto · S estepa · T tundra · F hielo"],
  ["3ª letra (temperatura)", "a verano caluroso (≥ 22 °C) · b verano templado · c verano fresco · d invierno muy frío · h cálido (media anual ≥ 18 °C) · k frío (media anual < 18 °C)"],
];

const C = (desc, crit, sa) => ({ desc, crit, sa });
const classes = {
  Af: C("Selva tropical lluviosa: calor constante y lluvias abundantes todos los meses, sin estación seca. Gran humedad y escasa variación térmica a lo largo del año.",
        "Grupo A y Pseco ≥ 60 mm.",
        "Amazonía central y occidental, Chocó y costa del Pacífico colombiano, litoral de las Guayanas."),
  Am: C("Tropical monzónico: muy lluvioso, pero con una estación seca corta cuya falta de agua compensan las lluvias del resto del año. Típico de bosques tropicales semihúmedos.",
        "Grupo A, Pseco < 60 mm y Pseco ≥ 100 − PA/25.",
        "Bordes de la Amazonía (sobre todo oriental), sectores de Colombia, Venezuela y las Guayanas, costa de Bahía."),
  Aw: C("Sabana tropical: cálido todo el año, con una estación seca marcada (normalmente en invierno) y una estación lluviosa. Paisajes de sabanas, cerrados y bosques secos.",
        "Grupo A, Pseco < 60 mm y Pseco < 100 − PA/25.",
        "Cerrado brasileño, Llanos del Orinoco, oriente de Bolivia, Pantanal, costa caribe de Colombia y Venezuela."),
  BWh: C("Desierto cálido: lluvias escasísimas e irregulares y temperatura media anual alta. Puede haber años sin precipitación.",
        "PA < 5 × Pumbral y temperatura media anual ≥ 18 °C.",
        "Costa del Perú, norte de Chile (Atacama), península de La Guajira."),
  BWk: C("Desierto frío: igual de seco que el desierto cálido, pero con temperatura media anual bajo 18 °C, por la latitud, la altitud o la influencia de corrientes frías.",
        "PA < 5 × Pumbral y temperatura media anual < 18 °C.",
        "Interior de Atacama y Puna de altura, Monte argentino (Cuyo), meseta patagónica."),
  BSh: C("Estepa cálida (semiárido cálido): algo más de lluvia que el desierto, concentrada en pocos meses; vegetación de matorral y bosque seco.",
        "5 × Pumbral ≤ PA < 10 × Pumbral y temperatura media anual ≥ 18 °C.",
        "Sertão del nordeste de Brasil, Chaco seco, valles secos andinos, sur de la costa ecuatoriana, márgenes de La Guajira."),
  BSk: C("Estepa fría (semiárido frío): lluvias escasas y temperaturas moderadas o frías; pastizales y matorrales.",
        "5 × Pumbral ≤ PA < 10 × Pumbral y temperatura media anual < 18 °C.",
        "Norte Chico de Chile, Patagonia oriental, precordillera de Cuyo y estepas andinas de altura."),
  Csa: C("Mediterráneo de verano caluroso: inviernos templados y lluviosos y veranos secos y calurosos.",
        "Grupo C, verano seco (Pseco de verano < 40 mm y < 1/3 del mes más lluvioso de invierno) y Tcálido ≥ 22 °C.",
        "Escaso en Sudamérica: algunos sectores interiores de Chile central. Tiende a expandirse en los escenarios futuros."),
  Csb: C("Mediterráneo de verano templado: lluvias concentradas en invierno y veranos secos pero no tan calurosos (mes más cálido bajo 22 °C).",
        "Grupo C, verano seco y Tcálido < 22 °C con al menos 4 meses ≥ 10 °C.",
        "Chile central (Valparaíso, Santiago, Concepción) y sectores cordilleranos de Argentina."),
  Csc: C("Mediterráneo de verano fresco: verano seco y corto, con menos de 4 meses sobre 10 °C.",
        "Grupo C, verano seco y 1 a 3 meses con media ≥ 10 °C.",
        "Sectores de montaña de los Andes de Chile y Argentina."),
  Cwa: C("Subtropical de invierno seco y verano caluroso: lluvias en verano e inviernos secos y suaves.",
        "Grupo C, invierno seco (mes más seco de invierno < 1/10 del más lluvioso de verano) y Tcálido ≥ 22 °C.",
        "Interior del sudeste de Brasil, Noroeste argentino, valles subandinos de Bolivia y Paraguay occidental."),
  Cwb: C("Subtropical de altura (invierno seco, verano templado): clima de 'eterna primavera' de montaña tropical, con lluvias de verano.",
        "Grupo C, invierno seco y Tcálido < 22 °C con al menos 4 meses ≥ 10 °C.",
        "Valles andinos de altura media (p. ej. Cusco, Cochabamba) y tierras altas del sudeste de Brasil."),
  Cwc: C("Subtropical de altura fresco: invierno seco y verano corto y fresco.",
        "Grupo C, invierno seco y 1 a 3 meses con media ≥ 10 °C.",
        "Sectores altos de los Andes centrales (Perú y Bolivia)."),
  Cfa: C("Subtropical húmedo: lluvias repartidas todo el año, veranos calurosos y húmedos e inviernos suaves.",
        "Grupo C, sin estación seca y Tcálido ≥ 22 °C.",
        "Pampa húmeda, Uruguay, sur de Brasil, Paraguay oriental y noreste argentino."),
  Cfb: C("Oceánico o templado húmedo: lluvias todo el año y veranos templados (mes más cálido bajo 22 °C).",
        "Grupo C, sin estación seca y Tcálido < 22 °C con al menos 4 meses ≥ 10 °C.",
        "Sur de Chile (Valdivia, Puerto Montt), sierras del sur de Brasil y Andes ecuatoriales (Quito, Bogotá)."),
  Cfc: C("Subpolar oceánico: húmedo todo el año, con veranos cortos y frescos e inviernos suaves por la influencia del mar.",
        "Grupo C, sin estación seca y 1 a 3 meses con media ≥ 10 °C.",
        "Fiordos y canales de la Patagonia occidental, Tierra del Fuego."),
  ET: C("Tundra o páramo de altura: ningún mes supera 10 °C de media, pero al menos uno está sobre 0 °C. Vegetación baja (pastos, musgos, puna, páramo).",
        "Tcálido entre 0 °C y 10 °C.",
        "Altiplano y alta cordillera andina, páramos, Islas Malvinas/Falkland e islas australes."),
  EF: C("Hielo perpetuo: todos los meses bajo 0 °C de media; nieve y hielo permanentes.",
        "Tcálido ≤ 0 °C.",
        "Campos de hielo patagónicos y las cumbres más altas de los Andes."),
};

/* Clases D (y otras no descritas arriba): descripción compuesta a partir de las letras */
const P2 = { s: "verano seco", w: "invierno seco", f: "sin estación seca" };
const T3 = { a: "verano caluroso (mes más cálido ≥ 22 °C)", b: "verano templado (≥ 4 meses sobre 10 °C)",
             c: "verano fresco y corto (1 a 3 meses sobre 10 °C)", d: "invierno extremadamente frío (mes más frío < −38 °C)" };
["Dsa","Dsb","Dsc","Dsd","Dwa","Dwb","Dwc","Dwd","Dfa","Dfb","Dfc","Dfd"].forEach((k) => {
  classes[k] = C(`Frío continental con ${P2[k[1]]} y ${T3[k[2]]}. Inviernos con el mes más frío bajo 0 °C y nieve estacional.`,
    `Grupo D (Tcálido > 10 °C y Tfrío ≤ 0 °C), ${P2[k[1]]}, ${T3[k[2]]}.`,
    k[2] === "d" || k[2] === "a" ? "No se presenta en Sudamérica." : "Muy escaso: alta cordillera de los Andes del sur (Chile y Argentina), en pequeños sectores.");
});

const ssp = {
  ssp119: { short: "Muy bajas emisiones", desc: "Emisiones netas cero hacia mediados de siglo. Calentamiento global estimado ≈ 1,4 °C a fines de siglo (IPCC AR6)." },
  ssp126: { short: "Bajas emisiones", desc: "Fuerte mitigación y desarrollo sostenible. Calentamiento estimado ≈ 1,8 °C a fines de siglo (IPCC AR6)." },
  ssp245: { short: "Emisiones intermedias", desc: "Escenario intermedio, cercano a las políticas actuales. Calentamiento estimado ≈ 2,7 °C a fines de siglo (IPCC AR6)." },
  ssp370: { short: "Altas emisiones", desc: "Rivalidad regional y poca mitigación. Calentamiento estimado ≈ 3,6 °C a fines de siglo (IPCC AR6)." },
  ssp434: { short: "Bajas-intermedias, mundo desigual", desc: "Mundo desigual con mitigación moderada; forzamiento de 3,4 W/m² en 2100." },
  ssp460: { short: "Intermedias-altas, mundo desigual", desc: "Mundo desigual con mitigación limitada; forzamiento de 6,0 W/m² en 2100." },
  ssp585: { short: "Muy altas emisiones", desc: "Desarrollo basado en combustibles fósiles. Calentamiento estimado ≈ 4,4 °C a fines de siglo (IPCC AR6)." },
};

return { groups, letters, classes, ssp };
})();
