// resultados.js
alertify.defaults.notifier.position = 'top-right';

const selectPaciente = document.getElementById('paciente');
const galeria = document.getElementById('galeria');

// Desactivar índices al iniciar
function desactivarIndices() {
  document.querySelectorAll(".select-indice").forEach(sel => {
    sel.disabled = true;
    sel.value = ""; 
  });

  // Limpiar box de resultados
  document.getElementById("reid_total").textContent = "";
  document.getElementById("swede_total").textContent = "";

  // Quitar colores previos
  document.getElementById("reid_total").className = "";
  document.getElementById("swede_total").className = "";
}
desactivarIndices();



let chartPatrones = null;
selectPaciente.addEventListener('change', async () => {
  const paciente_id = selectPaciente.value;
  galeria.innerHTML = ''; // Limpiar galería

  if (!paciente_id) {
    desactivarIndices();
    return;
  }

  document.querySelectorAll(".select-indice").forEach(sel => {
    sel.disabled = false;
  });

  try {
  // 1️⃣ Obtener índices del paciente
    const respIndices = await fetch(`/resultados/obtener_indices/${paciente_id}`);
    const dataIndices = await respIndices.json();

    if (
      dataIndices.success &&
      dataIndices.found &&
      Object.values(dataIndices.indices.reid).some(v => v !== null) &&
      Object.values(dataIndices.indices.swede).some(v => v !== null)
    ) {
      // Paciente tiene índices guardados → cargar y deshabilitar
      cargarIndicesGuardados(dataIndices.indices);
    } else {
      // Paciente sin índices → habilitar selects y botón para ingresar nuevos
      document.querySelectorAll(".select-indice").forEach(sel => {
        sel.disabled = false;
        sel.value = ""; // limpiar valores
      });
      const boton = document.getElementById("guardar_indices");
      boton.disabled = false;
      boton.classList.remove('cursor-not-allowed', 'opacity-50');

      document.getElementById("reid_total").className = "";
      document.getElementById("swede_total").className = "";  

      document.getElementById("reid_total").textContent = "";
      document.getElementById("swede_total").textContent = "";
    }


    const response = await fetch(`/resultados/datos_paciente?paciente_id=${paciente_id}`);
    const data = await response.json();

    if (!data.imagenes || data.imagenes.length === 0) {
      alertify.dismissAll();
      alertify.warning("No se encontraron imágenes para este paciente.");
      
      if (chartPatrones) {
        chartPatrones.destroy();
        chartPatrones = null;
      }
      return;
    }

    // Agrupar imágenes por serie
    const series = {};
    data.imagenes.forEach(img => {
      const serieMatch = img.ruta.match(/Serie-\d{2}/);
      const serie = serieMatch ? serieMatch[0] : "Serie-Desconocida";
      if (!series[serie]) series[serie] = [];
      series[serie].push(img);
    });

    // Mantener orden por serie
    Object.keys(series).forEach(serie => {
      series[serie].forEach(imgData => {
        const contenedor = document.createElement('div');
        contenedor.className = "relative inline-block m-1 w-36 h-36";

        const canvas = document.createElement('canvas');
        canvas.width = 144;  
        canvas.height = 144; 
        const ctx = canvas.getContext('2d');

        const img = new Image();
        img.src = imgData.ruta;

        img.onload = () => {
          // Escalar la imagen al canvas
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          // Dibujar ROIs si existen
          if (imgData.rois && imgData.rois.length === 4) {
            const roiColors = ['#1f77b4', '#2ca02c', '#d62728', '#ff7f0e']; // ROI1..ROI4
            
            imgData.rois.forEach((roi, i) => {
              const escalaX = canvas.width / img.width;
              const escalaY = canvas.height / img.height;
              ctx.fillStyle = roiColors[i]; 
              ctx.beginPath();
              ctx.arc(roi.x * escalaX, roi.y * escalaY, 5, 0, Math.PI*2);
              ctx.fill();
            });
          }
        };

        contenedor.appendChild(canvas);
        galeria.appendChild(contenedor);
      });

      // Separador visual entre series
      const separador = document.createElement('div');
      separador.style.width = '100%';
      separador.style.height = '4px';
      separador.style.backgroundColor = '#555';
      separador.style.margin = '4px 0';
      galeria.appendChild(separador);
    });

    await cargarPatronesYGraficar(paciente_id);

  } catch (error) {
    alertify.error("Error al cargar imágenes: " + error.message);
  }
});

async function cargarPatronesYGraficar(paciente_id) {
  try {
      alertify.dismissAll();
      alertify.message("Cargando datos...");
      if (chartPatrones) {
        chartPatrones.destroy();
        chartPatrones = null;
      }

    const resp = await fetch(`/resultados/patrones?paciente_id=${encodeURIComponent(paciente_id)}`);
    const j = await resp.json();
    if (!j.success) {
      alertify.error(j.message || "No se pudieron obtener patrones");
      return;
    }

    const data = j.data;
    const times = data.times; // indices de frames (1..N)
    const resultados = data.resultados;
    const rois = data.rois;

    // Preparar datasets para Chart.js
    const colors = ['#1f77b4', '#2ca02c', '#d62728', '#ff7f0e']; // ROI1..ROI4
    const datasets = [];

    for (let i = 0; i < 4; i++) {
      const key = `ROI${i+1}`;
      const r = resultados[key];

      if (!r) continue;

      datasets.push({
        label: key,
        data: r.percent_formula.map(v => v === null ? null : Number(v.toFixed(2))),
        borderColor: colors[i],
        backgroundColor: colors[i],
        spanGaps: true,
        fill: false,
        hidden: false
      });
    }

    // Extraer todos los valores reales de todas las ROIs
    const marginPct = 0.25;   
    let allValues = [];

    datasets.forEach(ds => {
      allValues = allValues.concat(
        ds.data.filter(v => v !== null && !isNaN(v))
      );
    });

    let ymin = Math.min(...allValues);
    let ymax = Math.max(...allValues);
    let rango = ymax - ymin;
    let margen = rango * marginPct;

    if (rango === 0) {
      margen = Math.abs(ymax) * marginPct || 1;
    }

    let suggestedMin = ymin - margen;
    let suggestedMax = ymax + margen;

    //Mantener 0 al centro:
    function mantenerCeroCentrado(chart) {
      const scale = chart.scales.y;

      // Valores actuales después del zoom
      const rangoSuperior = scale.max;
      const rangoInferior = scale.min;

      // Hallar la distancia máxima a 0 para mantener simetría
      const maxAbs = Math.max(Math.abs(rangoSuperior), Math.abs(rangoInferior));

      // Forzar que el eje sea simétrico respecto a 0
      scale.options.suggestedMax = maxAbs;
      scale.options.suggestedMin = -maxAbs;

      chart.update('none'); 
  }

    // Crear o actualizar chart
    const ctx = document.getElementById('chartPatrones').getContext('2d');

    if (chartPatrones) {
      chartPatrones.data.labels = times;
      chartPatrones.data.datasets = datasets;
      chartPatrones.update();
    } else {
      chartPatrones = new Chart(ctx, {
        type: 'line',
        data: {
          labels: times,
          datasets: datasets
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          stacked: false,
          plugins: {
            title: { display: true, text: '% Cambio post ácido acético' },
            legend: { position: 'top' },
            zoom: {
            zoom: {
              wheel: {
                enabled: true
              },
              pinch: {
                enabled: true 
              },
              mode: 'y', onZoomComplete({chart}) {mantenerCeroCentrado(chart);}
            },
            pan: {
              enabled: true,
              mode: 'y', nZoomComplete({chart}) {mantenerCeroCentrado(chart);},
              modifierKey: 'shift' 
            }
          }
          },
          scales: {
            x: { display: true, title: { display: true, text: 'Frame' } },
            y: { display: true, title: { display: true, text: '% Cambio'},suggestedMin: suggestedMin, suggestedMax: suggestedMax}
          }
        }
      });
      chartPatrones.resetZoom();
    }
    alertify.dismissAll();
    alertify.success("Datos cargados con éxito");

    // Botones de acercar y alejar el zoom
    document.getElementById('zoomIn').addEventListener('click', () => {
      chartPatrones.zoom(1.2);  
    });

    document.getElementById('zoomOut').addEventListener('click', () => {
      chartPatrones.zoom(0.8);  
    });

    document.getElementById('resetZoom').addEventListener('click', () => {
      chartPatrones.resetZoom();
    });
  } catch (err) {
    console.error(err);
    alertify.error("Error al obtener gráfica: " + err.message);
  }
}

// Indices de Reid y Swede Score
// === REID SCORE ===
const reidMap = {
  margen: {
    "Bordes irregulares, difusos o plumosos": 0,
    "Bordes lisos y rectos, contorno nítido": 1,
    "Bordes enrollados o con demarcación interna": 2
  },
  color: {
    "Blanco tenue, translúcido o brillante": 0,
    "Blanco intermedio, grisáceo brillante": 1,
    "Blanco denso, opaco o blanco ostra": 2
  },
  vasos: {
    "Vasos finos o mal definidos": 0,
    "Sin vasos visibles": 1,
    "Punteado grueso o mosaico definido": 2
  },
  yodo: {
    "Marrón homogéneo o lesión trivial": 0,
    "Captación parcial o moteada (caparazón de tortuga)": 1,
    "Amarillo mostaza intenso (lesión importante)": 2
  }
};

// === SWEDE SCORE ===
const swedeMap = {
  acetocaptacion: {
    "Transparente o tenue": 0,
    "Blanco lechoso o nebuloso": 1,
    "Blanco denso, opaco (blanco ostra/tiza)": 2
  },
  margenes: {
    "Difusos, irregulares o condiloma": 0,
    "Definidos pero regulares": 1,
    "Definidos e irregulares / enrollados": 2
  },
  vasos: {
    "Finos y regulares": 0,
    "Ausentes tras ácido": 1,
    "Gruesos, atípicos o mosaico/punteado grueso": 2
  },
  tamano: {
    "< 5 mm o < 1 cuadrante": 0,
    "5–15 mm o 2 cuadrantes": 1,
    "> 15 mm / 3–4 cuadrantes / invade canal": 2
  },
  yodo: {
    "Marrón caoba (captación normal)": 0,
    "Captación parcial o moteada": 1,
    "Amarillo mostaza intenso (no capta)": 2
  }
};

function llenarSelect(id, opciones) {
  const select = document.getElementById(id);
  select.innerHTML = `<option value="">Seleccione...</option>`;
  Object.keys(opciones).forEach(texto => {
    const opt = document.createElement("option");
    opt.value = texto;
    opt.textContent = texto;
    select.appendChild(opt);
  });
}

// Llenado automático
llenarSelect("reid_margen", reidMap.margen);
llenarSelect("reid_color", reidMap.color);
llenarSelect("reid_vasos", reidMap.vasos);
llenarSelect("reid_yodo", reidMap.yodo);

llenarSelect("swede_aceto", swedeMap.acetocaptacion);
llenarSelect("swede_margenes", swedeMap.margenes);
llenarSelect("swede_vasos", swedeMap.vasos);
llenarSelect("swede_tamano", swedeMap.tamano);
llenarSelect("swede_yodo", swedeMap.yodo);

// Cálculo automático Reid
document.querySelectorAll("#reid_margen, #reid_color, #reid_vasos, #reid_yodo")
  .forEach(select => select.addEventListener("change", calcularReid));

function calcularReid() {
  const total =
    (reidMap.margen[reid_margen.value] ?? 0) +
    (reidMap.color[reid_color.value] ?? 0) +
    (reidMap.vasos[reid_vasos.value] ?? 0) +
    (reidMap.yodo[reid_yodo.value] ?? 0);

  document.getElementById("reid_total").textContent = total;
  calcularSeveridadReid(total);
}

// Cálculo automático Swede
document.querySelectorAll("#swede_aceto, #swede_margenes, #swede_vasos, #swede_tamano, #swede_yodo")
  .forEach(select => select.addEventListener("change", calcularSwede));

function calcularSwede() {
  const total =
    (swedeMap.acetocaptacion[swede_aceto.value] ?? 0) +
    (swedeMap.margenes[swede_margenes.value] ?? 0) +
    (swedeMap.vasos[swede_vasos.value] ?? 0) +
    (swedeMap.tamano[swede_tamano.value] ?? 0) +
    (swedeMap.yodo[swede_yodo.value] ?? 0);

  document.getElementById("swede_total").textContent = total;
  calcularSeveridadSwede(total);
}


//Calculo de severidad
function calcularSeveridadReid(valor) {
    const box = document.getElementById("reid_total");

    // Resetear clases
    box.className = "severity-box";

    if (valor <= 2) {
        box.classList.add("sev-low");
        box.textContent = `Reid: ${valor} (Bajo Grado)`;
    } else if (valor <= 5) {
        box.classList.add("sev-mid");
        box.textContent = `Reid: ${valor} (Intermedio)`;
    } else {
        box.classList.add("sev-high");
        box.textContent = `Reid: ${valor} (Alto Grado)`;
    }
}

function calcularSeveridadSwede(valor) {
   const box = document.getElementById("swede_total");

    box.className = "severity-box";

    if (valor <= 4) {
        box.classList.add("sev-low");
        box.textContent = `Swede: ${valor} (Bajo Grado)`;
    } else if (valor <= 7) {
        box.classList.add("sev-mid");
        box.textContent = `Swede: ${valor} (Intermedio)`;
    } else {
        box.classList.add("sev-high");
        box.textContent = `Swede: ${valor} (Alto Grado)`;
    }
}


// Guardar índices
document.getElementById("guardar_indices").addEventListener("click", () => {
  if (!selectPaciente.value) {
    alertify.dismissAll();
    alertify.error("Seleccione un paciente");
    return;
  }

  const selectsReid = [reid_margen, reid_color, reid_vasos, reid_yodo];
  const selectsSwede = [
    swede_aceto,
    swede_margenes,
    swede_vasos,
    swede_tamano,
    swede_yodo,
  ];

  if (
    selectsReid.some((s) => s.value === "") ||
    selectsSwede.some((s) => s.value === "")
  ) {
    alertify.dismissAll();
    alertify.alert("Debe completar todos los campos de los índices.");
    return;
  }

  alertify.confirm(
    "¿Guardar los índices?",
    "¿Desea guardar los índices Reid y Swede para este paciente?",
    async function () {
      const boton = document.getElementById("guardar_indices");
      boton.disabled = true;

      const totalReid = 
      reidMap.margen[reid_margen.value] +
      reidMap.color[reid_color.value] +
      reidMap.vasos[reid_vasos.value] +
      reidMap.yodo[reid_yodo.value];

      const totalSwede = 
      swedeMap.acetocaptacion[swede_aceto.value] +
      swedeMap.margenes[swede_margenes.value] +
      swedeMap.vasos[swede_vasos.value] +
      swedeMap.tamano[swede_tamano.value] +
      swedeMap.yodo[swede_yodo.value];


      const datosIndices = {
      paciente_id: selectPaciente.value,
      reid: {
        margen: reidMap.margen[reid_margen.value],
        color: reidMap.color[reid_color.value],
        vasos: reidMap.vasos[reid_vasos.value],
        yodo: reidMap.yodo[reid_yodo.value],
        total: totalReid
      },
      swede: {
        aceto: swedeMap.acetocaptacion[swede_aceto.value],
        margenes: swedeMap.margenes[swede_margenes.value],
        vasos: swedeMap.vasos[swede_vasos.value],
        tamano: swedeMap.tamano[swede_tamano.value],
        yodo: swedeMap.yodo[swede_yodo.value],
        total: totalSwede
      }
    };


      const response = await fetch("/resultados/guardar_indices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(datosIndices),
      });

      const data = await response.json();

      boton.disabled = false;

      if (data.success) {
        alertify.success("Índices guardados correctamente");
        document.getElementById("guardar_indices").disabled = true;
        document.getElementById("guardar_indices").classList.add('cursor-not-allowed', 'opacity-50');
      } else {
        alertify.error("Error: " + data.message);
      }
    },
    function () {
      alertify.message("Cancelado");
    }
  );
});


//Cargar índices
function invertirMapa(mapa) {
  const invertido = {};
  for (const clave in mapa) {
    invertido[ mapa[clave] ] = clave;
  }
  return invertido;
}

const reidMapInverso = {
  margen: invertirMapa(reidMap.margen),
  color: invertirMapa(reidMap.color),
  vasos: invertirMapa(reidMap.vasos),
  yodo: invertirMapa(reidMap.yodo)
};

const swedeMapInverso = {
  aceto: invertirMapa(swedeMap.acetocaptacion), 
  margenes: invertirMapa(swedeMap.margenes),
  vasos: invertirMapa(swedeMap.vasos),
  tamano: invertirMapa(swedeMap.tamano),
  yodo: invertirMapa(swedeMap.yodo)
};


function cargarIndicesGuardados(indices) {
  // Reid
  reid_margen.value = reidMapInverso.margen[ indices.reid.margen ];
  reid_color.value  = reidMapInverso.color[ indices.reid.color ];
  reid_vasos.value  = reidMapInverso.vasos[ indices.reid.vasos ];
  reid_yodo.value   = reidMapInverso.yodo[ indices.reid.yodo ];

  // Swede
  swede_aceto.value    = swedeMapInverso.aceto[ indices.swede.aceto ];
  swede_margenes.value = swedeMapInverso.margenes[ indices.swede.margenes ];
  swede_vasos.value    = swedeMapInverso.vasos[ indices.swede.vasos ];
  swede_tamano.value   = swedeMapInverso.tamano[ indices.swede.tamano ];
  swede_yodo.value     = swedeMapInverso.yodo[ indices.swede.yodo ];

  calcularReid();
  calcularSwede();

  document.getElementById("guardar_indices").disabled = true;
  document.getElementById("guardar_indices").classList.add('cursor-not-allowed', 'opacity-50');
  document.querySelectorAll(".select-indice").forEach(sel => {
    sel.disabled = true;
  });
}
