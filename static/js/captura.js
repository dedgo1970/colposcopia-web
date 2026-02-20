// === captura.js ===
alertify.defaults.notifier.position = 'top-right';

let videoStream = null;
let imagenesCapturadas = [];
let contadorFotos = 0;

// Elementos del DOM
const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const btnCapturar = document.getElementById('btnCapturar');
const btnGuardar = document.getElementById('btnGuardar');
const galeria = document.getElementById('galeria');
const selectPaciente = document.getElementById('paciente');
const imagenYodoLugol = false;

const btnROIs = document.getElementById("btnROIs");
const modalROIs = document.getElementById("modalROIs");
const canvasROIs = document.getElementById("canvasROIs");
const btnGuardarROI = document.getElementById("btnGuardarROI");
const btnCancelarROI = document.getElementById("btnCancelarROI");
const btnIniciarPrueba = document.getElementById("btnIniciarPrueba");
const btnYodoLugol = document.getElementById("btnLugol");
const btnGuardarYodo = document.getElementById("btnGuardarYodo");

document.getElementById("galeria-serie1").classList.add("hidden");
document.getElementById("galeria-serie2").classList.add("hidden");

let puntosROI = [];
let imgROI = new Image();

// Bontones deshabilitados
btnROIs.disabled = true;
btnROIs.classList.add('cursor-not-allowed', 'opacity-50');
btnGuardar.disabled = true;
btnGuardar.classList.add('cursor-not-allowed', 'opacity-50');
btnIniciarPrueba.disabled = true;
btnIniciarPrueba.classList.add('cursor-not-allowed', 'opacity-50');
btnCapturar.disabled = true;
btnCapturar.classList.add('cursor-not-allowed', 'opacity-50');



// 🎯 1. Activar cámara solo cuando se elige un paciente
let pacienteActual = null; // ← Guarda el ID del paciente actual para control de cambio

selectPaciente.addEventListener('change', async (event) => {
  const nuevoId = event.target.value;

  // 🧠 Si ya hay capturas y se quiere cambiar de paciente
  if (imagenesCapturadas.length > 0 && pacienteActual && nuevoId !== pacienteActual) {
    alertify.confirm(
      "Cambio de paciente",
      "Tienes imágenes capturadas sin guardar. Si cambias de paciente se perderán. ¿Deseas continuar?",
      async function () {
        // ✅ Aceptó cambiar
        imagenesCapturadas = [];
        galeria.innerHTML = "";
        contadorFotos = 0;
        detenerCamara();

        btnGuardar.disabled = true;
        btnGuardar.classList.add('cursor-not-allowed', 'opacity-50');
        btnGuardar.classList.replace('bg-blue-600', 'bg-gray-400');

        pacienteActual = nuevoId;

        if (!nuevoId) {
          btnCapturar.disabled = true;
          btnCapturar.classList.replace('bg-blue-600', 'bg-gray-400');
          return;
        }

        try {
          // Solicitar acceso a la cámara
          videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
          video.srcObject = videoStream;

          btnCapturar.disabled = false;
          btnCapturar.classList.remove('cursor-not-allowed', 'opacity-50');
        } catch (error) {
          alertify.error("No se pudo acceder a la cámara: " + error.message);
        }
      },
      function () {
        // ❌ Canceló: restaurar paciente anterior
        selectPaciente.value = pacienteActual;
      }
    ).set('labels', { ok: 'Cambiar', cancel: 'Cancelar' });

    return;
  }

  if (nuevoId) {
    try {
      const resp = await fetch(`/captura/verificar_fotos?paciente_id=${nuevoId}`);
      const data = await resp.json();

      if (data.tiene_fotos) {
        // ❗ Mostrar advertencia
        let continuar = false;
        await new Promise(resolve => {
          alertify.confirm(
            "Advertencia",
            "Este paciente ya tiene fotografías guardadas. Si continúas, serán sobrescritas.<br><br>¿Deseas continuar?",
            function () {
              continuar = true;
              resolve();
            },
            function () {
              continuar = false;
              resolve();
            }
          ).set('labels', { ok: 'Sobrescribir', cancel: 'Cancelar' });
        });

        if (!continuar) {
          // Usuario canceló → revertimos el select
          alertify.message("Operación cancelada");
          selectPaciente.value = pacienteActual;
          return;
        }

        alertify.warning("Se sobrescribirán las fotografías previas");
      }

    } catch (error) {
      alertify.error("Error verificando fotos del paciente");
    }
  }

  // 💡 Si no hay imágenes capturadas o es la primera vez que selecciona un paciente
  pacienteActual = nuevoId;

  if (!nuevoId) {
    detenerCamara();
    btnCapturar.disabled = true;
    btnCapturar.classList.replace('bg-blue-600', 'bg-gray-400');
    return;
  }

  // 🚀 Apertura segura de cámara compatible con móviles
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    alertify.error("Este navegador no soporta la cámara o necesita conexión segura (HTTPS).");
    return;
  }

  try {
      videoStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" } // Usa cámara trasera en móviles
    });
      video.srcObject = videoStream;
      video.play();
      btnCapturar.disabled = false;
      btnCapturar.classList.remove('cursor-not-allowed', 'opacity-50');
  } catch (error) {
    alertify.error("No se pudo acceder a la cámara: " + error.message);
  }

});


// 🎥 2. Capturar imagen desde el video
function actualizarEstadoCaptura() {
  if (contadorFotos < 2) {
    btnCapturar.disabled = false;
    btnCapturar.classList.remove('cursor-not-allowed', 'opacity-50');
    btnROIs.disabled = true;
    btnROIs.classList.add('cursor-not-allowed', 'opacity-50');
  } else {
    btnCapturar.disabled = true;
    btnCapturar.classList.add('cursor-not-allowed', 'opacity-50');

    btnROIs.disabled = false;
    btnROIs.classList.remove('cursor-not-allowed', 'opacity-50');
  }
}

btnCapturar.addEventListener('click', () => {
  if (!videoStream) {
    alertify.error("Activa la cámara primero seleccionando un paciente.");
    return;
  }

  if (contadorFotos >= 2) {
    alertify.dismissAll();
    alertify.message("Ya se tomaron las fotos requeridas.");
    return;
  }

  const context = canvas.getContext('2d');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;

  context.drawImage(video, 0, 0, canvas.width, canvas.height);

  // Filtro verde para la segunda foto
  if (contadorFotos === 1) {
    context.fillStyle = "rgba(0, 255, 0, 0.25)";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  const dataURL = canvas.toDataURL('image/png');
  const tipo = contadorFotos === 0 ? "normal" : "verde";

  imagenesCapturadas.push({ tipo, data: dataURL });

  // Crear miniatura
  const contenedor = document.createElement('div');
  contenedor.className = "relative inline-block m-2 w-32 h-32";

  const img = document.createElement('img');
  img.src = dataURL;
  img.className = "rounded shadow-md w-full h-full object-cover";

  // Botón eliminar
  const btnEliminar = document.createElement('button');
  btnEliminar.innerHTML = '✖';
  btnEliminar.className = "absolute top-1 right-1 bg-red-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs shadow hover:bg-red-700";

  // Comportamiento del botón eliminar según tipo de imagen
  btnEliminar.addEventListener('click', () => {
    if (tipo === "normal" && imagenesCapturadas.some(i => i.tipo === "verde")) {
      alertify.dismissAll();
      alertify.error("No se puede eliminar la foto normal si ya existe la foto con filtro verde.");
      return;
    }

    // Eliminar normalmente
    const index = imagenesCapturadas.findIndex(i => i.data === dataURL);
    if (index > -1) imagenesCapturadas.splice(index, 1);
    contenedor.remove();

    contadorFotos = imagenesCapturadas.length;
    actualizarEstadoCaptura();

    btnGuardar.disabled = true;
    btnGuardar.classList.add('cursor-not-allowed', 'opacity-50');
    btnGuardar.classList.replace('bg-blue-600', 'bg-gray-400');

    alertify.message(`Imagen ${tipo} eliminada`);
  });

  contenedor.appendChild(img);
  contenedor.appendChild(btnEliminar);
  galeria.appendChild(contenedor);

  contadorFotos++;
  actualizarEstadoCaptura();

  if (contadorFotos === 1)
    alertify.success("Foto 1 (normal) capturada");
  else if (contadorFotos === 2)
    alertify.success("Foto 2 (filtro verde) capturada");
});



// 💾 3. Guardar imágenes en el servidor
btnGuardar.addEventListener('click', async () => {
  const idPaciente = selectPaciente.value;

  if (!idPaciente) {
    alertify.error("Debe seleccionar un paciente antes de guardar.");
    return;
  }

  if (imagenesCapturadas.length === 0) {
    alertify.error("No hay imágenes capturadas para guardar.");
    return;
  }

  try {
    alertify.dismissAll();
    alertify.message("Guardando fotografías...");

    const response = await fetch('/captura/guardar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paciente_id: idPaciente,
        imagenes: imagenesCapturadas
      })
    });

    const data = await response.json();
    if (data.success) {
      alertify.dismissAll();
      alertify.success("Imágenes guardadas correctamente");
      imagenesCapturadas = [];
      galeria.innerHTML = "";
      btnCapturar.classList.add("hidden"); 
      btnGuardar.classList.add("hidden");
      document.getElementById("galeria-serie1").classList.remove("hidden");
      document.getElementById("galeria-serie2").classList.remove("hidden");

      btnGuardar.disabled = true;
      btnGuardar.classList.add('cursor-not-allowed', 'opacity-50');

      btnIniciarPrueba.disabled = false;
      btnIniciarPrueba.classList.remove('cursor-not-allowed', 'opacity-50');
    } else {
      alertify.error(data.message);
    }
  } catch (error) {
    alertify.error("Error al guardar: " + error.message);
  }
});


// ⛔ 4. Detener la cámara cuando se cambia el paciente o se sale
function detenerCamara() {
  if (videoStream) {
    const tracks = videoStream.getTracks();
    tracks.forEach(track => track.stop());
    videoStream = null;
    video.srcObject = null;
  }
}

// 💾 5. Seleccionar ROIs
btnROIs.addEventListener("click", () => {
  const imgNormal = imagenesCapturadas.find(i => i.tipo === "normal");
  if (!imgNormal) {
    alertify.error("Primero debe tomar las dos fotos (normal y verde).");
    return;
  }

  imgROI.src = imgNormal.data;
  modalROIs.classList.remove("hidden");

  imgROI.onload = () => {
    canvasROIs.width = imgROI.width;
    canvasROIs.height = imgROI.height;
    const ctx = canvasROIs.getContext("2d");
    ctx.drawImage(imgROI, 0, 0);
  };
});

canvasROIs.addEventListener("click", (e) => {
  if (puntosROI.length >= 4) return;

  // Obtener coordenadas corregidas según el escalado del canvas
  const coords = corregirCoordenadas(canvasROIs, e.clientX, e.clientY);

  const x = coords.x;
  const y = coords.y;

  puntosROI.push({ x, y });

  // Dibujar punto real en el canvas
  const ctx = canvasROIs.getContext("2d");
  ctx.fillStyle = "red";
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fill();

  if (puntosROI.length === 4) btnGuardarROI.disabled = false;
});

btnGuardarROI.addEventListener("click", async () => {
  const paciente_id = selectPaciente.value;
  if (!paciente_id) {
    alertify.error("Debe seleccionar un paciente");
    return;
  }

  try {
    const response = await fetch('/captura/guardar_rois', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paciente_id,
        rois: puntosROI
      })
    });

    const data = await response.json();
    if (data.success) {
      alertify.dismissAll();
      alertify.success("ROIs guardadas correctamente");
      modalROIs.classList.add("hidden");
      puntosROI = [];

      btnGuardar.disabled = false;
      btnGuardar.classList.remove('cursor-not-allowed', 'opacity-50');
      btnROIs.disabled = true;
      btnROIs.classList.add('cursor-not-allowed', 'opacity-50');
    } else {
      alertify.error(data.message);
    }
  } catch (error) {
    alertify.error("Error al guardar ROIs: " + error.message);
  }
});

btnCancelarROI.addEventListener("click", () => {
  modalROIs.classList.add("hidden");
  puntosROI = [];
});


// 💾 6. Borrar ROIs 
const btnBorrarROI = document.getElementById("btnBorrarROI");

btnBorrarROI.addEventListener("click", () => {
  if (puntosROI.length === 0) {
    alertify.dismissAll();
    alertify.message("No hay puntos para borrar.");
    return;
  }

  // Limpiar los puntos del arreglo y redibujar la imagen original
  puntosROI = [];
  const ctx = canvasROIs.getContext("2d");
  ctx.clearRect(0, 0, canvasROIs.width, canvasROIs.height);
  ctx.drawImage(imgROI, 0, 0);

  // Deshabilitar el botón de guardar hasta que haya 4 puntos de nuevo
  btnGuardarROI.disabled = true;
  
  alertify.dismissAll();
  alertify.message("Selección de ROIs borrada.");
});

// Corrige coordenadas cuando el canvas está visualmente redimensionado
function corregirCoordenadas(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();

  const escalaX = canvas.width / rect.width;
  const escalaY = canvas.height / rect.height;

  return {
    x: (clientX - rect.left) * escalaX,
    y: (clientY - rect.top) * escalaY
  };
}


// 📷 7. Iniciar Prueba ===
btnIniciarPrueba.addEventListener('click', async () => {
  if (!videoStream) {
    alertify.error("Activa la cámara primero seleccionando un paciente.");
    return;
  }

  alertify.dismissAll();
  alertify.confirm(
    "Iniciar Prueba",
    "Se tomarán 10 fotografías, se aplicara ácido acético y luego se tomarán otras 180 fotografías. ¿Deseas continuar?",
    async function () {
      alertify.message("Iniciando prueba...");

      btnIniciarPrueba.disabled = true;
      btnIniciarPrueba.classList.add('cursor-not-allowed', 'opacity-50');

      selectPaciente.disabled = true;
      selectPaciente.classList.add('cursor-not-allowed', 'opacity-50');

      await iniciarPruebaAutomatica();
    },
    function () {
      alertify.message("Prueba cancelada.");
    }
  ).set('labels', { ok: 'Iniciar', cancel: 'Cancelar' });
});

// Función que toma una sola foto desde el video
function capturarFotoAutomatica(prefijo, indice) {
  return new Promise((resolve) => {
    const context = canvas.getContext('2d');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataURL = canvas.toDataURL('image/png');
    const nombre = `${prefijo}-${indice.toString().padStart(2, '0')}`;

    resolve({ nombre, dataURL });
  });
}

// Función principal de la prueba
async function iniciarPruebaAutomatica() {
  const idPaciente = selectPaciente.value;
  if (!idPaciente) {
    alertify.error("Debe seleccionar un paciente.");
    return;
  }

  let fotos = [];
  let tiempo = 10;
  const galeria = document.getElementById('galeria');

  // === Fase 1: 10 fotografías ===
  alertify.dismissAll();
  alertify.message("Tomando primeras 10 fotos...");
  await new Promise((res) => setTimeout(res, 1500));
  for (let i = 1; i <= 10; i++) {
    const foto = await capturarFotoAutomatica("Serie-01", i);
    fotos.push(foto);

    mostrarMiniaturaEnGaleria("Serie-01", foto.dataURL);
    alertify.dismissAll();
    alertify.message(`Aplicar ácido acético<br>${tiempo} segundos...`);
     tiempo--;
    await new Promise((res) => setTimeout(res, 1000)); 
  }

  // === Fase 2: 180 fotografías más ===
  alertify.dismissAll();
  alertify.message("Tomando siguientes 180 fotos...");
  await new Promise((res) => setTimeout(res, 1500));
  for (let i = 1; i <= 60; i++) {
    const foto = await capturarFotoAutomatica("Serie-02", i);
    fotos.push(foto);

    mostrarMiniaturaEnGaleria("Serie-02", foto.dataURL);
    alertify.dismissAll();
    alertify.success(`Foto ${i} / 180 capturada`);

    await new Promise((res) => setTimeout(res, 1000));
  }

    alertify.dismissAll();
    alertify.message("Guardando fotografías...");

  // === Enviar todas las fotos al backend ===
  try {
    const response = await fetch('/captura/guardar_prueba', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paciente_id: idPaciente,
        fotos
      })
    });

    const data = await response.json();
    if (data.success) {
      alertify.dismissAll();
      alertify.success("Prueba completada y guardada correctamente.");
      // Mostrar el botón para volver al menú
      btnYodoLugol.classList.remove("hidden"); 
      btnROIs.classList.add("hidden");
      btnIniciarPrueba.classList.add("hidden");
    } else {
      alertify.error(data.message);
    }
  } catch (error) {
      btnIniciarPrueba.disabled = false;
      btnIniciarPrueba.classList.remove('cursor-not-allowed', 'opacity-50');
      alertify.error("Error al guardar la prueba: " + error.message);
  }
}

//Mostrar foto en miniatura
function mostrarMiniaturaEnGaleria(prefijo, dataURL) {
  const galeria = document.getElementById(
    prefijo === "Serie-01" ? "galeria-serie1" : "galeria-serie2"
  );

  const img = document.createElement("img");
  img.src = dataURL;
  img.className =
    "rounded shadow border border-gray-300 w-32 h-32 object-cover flex-shrink-0";
  galeria.appendChild(img);
}


// 8. Yodo Lugol
btnLugol.addEventListener("click", () => { 
    document.getElementById("galeria-serie1").classList.add("hidden");
    document.getElementById("galeria-serie2").classList.add("hidden"); 
    const canvas = document.getElementById("canvas");
    const video = document.getElementById("video");

    // Capturar frame
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataURL = canvas.toDataURL("image/png");

    // Mostrar miniatura
    const img = document.createElement("img");
    img.src = dataURL;
    img.classList = "w-32 h-32 rounded shadow-md";
    galeria.innerHTML = "";
    galeria.appendChild(img);

    // Guardar en memoria para enviar al backend
    window.fotoLugol = {
        tipo: "lugol",
        data: dataURL
    };
    alertify.dismissAll();
    alertify.success("Imagen con Yodo Lugol capturada");
    btnGuardarYodo.classList.remove("hidden");
});

btnGuardarYodo.addEventListener('click', async () => {
  const idPaciente = selectPaciente.value;
  const imagenYodoBase64 = window.fotoLugol?.data;

  if (!idPaciente) {
    alertify.error("Debe seleccionar un paciente antes de guardar.");
    return;
  }

  if (!imagenYodoBase64) {
    alertify.error("No se capturó la imagen de Yodo Lugol.");
    return;
  }

  alertify.confirm(
    "Confirmar guardado",
    "¿Desea guardar la imagen tomada con Yodo Lugol?",
    async function () {
    try {
      alertify.dismissAll();
      alertify.message("Guardando fotografía de Yodo Lugol...");

      const response = await fetch('/captura/guardar_yodo_lugol', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
              paciente_id: idPaciente,
              imagen: imagenYodoBase64   
          })
      });

      const data = await response.json();

      if (data.success) {
          alertify.dismissAll();
          alertify.success("Imagen de Yodo Lugol guardada correctamente");

          btnLugol.classList.add("hidden"); 
          btnGuardarYodo.classList.add("hidden"); 

          document.getElementById("btnVolverMenu").classList.remove("hidden");
      } else {
          alertify.error(data.message);
      }

    } catch (error) {
      alertify.error("Error al guardar Yodo Lugol: " + error.message);
    }
  },
  function () {
      alertify.dismissAll;
      alertify.message("Guardado cancelado");
    }
  );
});

window.addEventListener('beforeunload', detenerCamara);
