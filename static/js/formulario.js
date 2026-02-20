// formulario.js

const nombre = document.getElementById('nombre');
const apellidoP = document.getElementById('apellidoP');
const apellidoM = document.getElementById('apellidoM');
const fechaNac = document.getElementById('fechaNac');
const edad = document.getElementById('edad');
const idPaciente = document.getElementById('idPaciente');

const fum = document.querySelector('input[name="fum"]');
const ultimaCitologia = document.querySelector('input[name="ultima_citologia"]');

const itsCheckbox = document.querySelector('input[name="its"]');
const itsOpciones = document.getElementById('itsOpciones');

// Calcular edad y generar ID
function actualizarIDyEdad() {
    if (!fechaNac.value) return;

    const today = new Date();
    const birthDate = new Date(fechaNac.value);

    if (birthDate.getFullYear() >= 2008) {
        alertify.error("La fecha de nacimiento debe ser menor a 2008.");
        fechaNac.value = "";
        edad.value = "";
        idPaciente.value = "";
        return;
    }

    // Calcular edad
    let years = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) years--;
    edad.value = years;

    // Primeras letras de nombre y apellidos
    const nombreTxt = (nombre.value.trim()[0] || "N").toUpperCase();
    const apePTxt = (apellidoP.value.trim()[0] || "N").toUpperCase();
    const apeMTxt = (apellidoM.value.trim()[0] || "N").toUpperCase();

    // Fecha actual en DD/MM/AA
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0'); // Mes +1
    const yy = String(now.getFullYear()).slice(-2);
    const fechaStr = `${dd}-${mm}-${yy}`;

    // Hora y minutos actuales
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const timeStr = `${hh}-${min}`;

    // Generar ID final
    idPaciente.value = `${nombreTxt}${apePTxt}${apeMTxt}--${fechaStr}--${timeStr}`;
}

fechaNac.addEventListener('change', actualizarIDyEdad);
[nombre, apellidoP].forEach(field => field.addEventListener('input', actualizarIDyEdad));

// Validar FUM
fum.addEventListener('change', () => {
    if (!fum.value) return;
    const fumDate = new Date(fum.value);
    const today = new Date();
    const birthDate = new Date(fechaNac.value);
    
    if (fumDate > today) {
        alertify.error("La fecha no puede ser mayor a la fecha actual.");
        fum.value = "";
    }
});

// Validar última citología
ultimaCitologia.addEventListener('change', () => {
    if (!ultimaCitologia.value) return;
    const citDate = new Date(ultimaCitologia.value);
    const today = new Date();
    const birthDate = new Date(fechaNac.value);

    if (citDate > today) {
        alertify.error("La fecha no puede ser mayor a la fecha actual.");
        ultimaCitologia.value = "";
    }
});

// Mostrar lista de ITS solo si se marca el checkbox
itsCheckbox.addEventListener('change', () => {
    itsOpciones.classList.toggle('hidden', !itsCheckbox.checked);
});

// Lógica para seleccionar "Otro" y desmarcar las demás
const itsTipoChecks = document.querySelectorAll('input[name="its_tipo"]');

itsTipoChecks.forEach(chk => {
    chk.addEventListener('change', () => {
        if (chk.value === "Otro" && chk.checked) {
            // Si selecciona "Otro", desmarcar todos los demás
            itsTipoChecks.forEach(c => {
                if (c.value !== "Otro") c.checked = false;
            });
        } else if (chk.value !== "Otro" && chk.checked) {
            // Si selecciona cualquier otra, desmarcar "Otro"
            itsTipoChecks.forEach(c => {
                if (c.value === "Otro") c.checked = false;
            });
        }
    });
});


// Validaciones al enviar el formulario
document.getElementById('formPaciente').addEventListener('submit', (e) => {
    const form = e.target;
    let valido = true;
    let mensaje = "";

    // Validar campos obligatorios
    form.querySelectorAll("input[required], select[required], textarea[required]").forEach(campo => {
        if (!campo.value.trim()) {
            valido = false;
            mensaje = "Por favor complete todos los campos obligatorios antes de guardar.";
        }
    });

    // Validar ITS si corresponde
    const itsCheck = document.querySelector('input[name="its"]');
    const itsTipos = document.querySelectorAll('input[name="its_tipo"]:checked');
    if (itsCheck.checked && itsTipos.length === 0) {
        valido = false;
        mensaje = "Debe seleccionar al menos una ITS si marcó antecedentes de ITS.";
    }

    // Validar congruencia de gestaciones, partos y abortos
    const gestaciones = parseInt(form.querySelector('input[name="gestaciones"]').value) || 0;
    const partos = parseInt(form.querySelector('input[name="partos"]').value) || 0;
    const abortos = parseInt(form.querySelector('input[name="abortos"]').value) || 0;

    if (gestaciones < 0) {
        valido = false;
        mensaje = ("El número de gestaciones no puede ser menor a 0");
    }
    else if (gestaciones > 20) {
        valido = false;
        mensaje = ("El número de gestaciones no puede ser mayor a 20");
    }
    else if ((partos + abortos) != gestaciones) {
        valido = false;
        mensaje = "El número de partos y abortos no coincide con el número de gestaciones.";
    }

    if (!valido) {
        e.preventDefault();
        alertify.error(mensaje);
    } else {
        // Crear campo oculto para ITS_Detalle
        const seleccionadas = Array.from(itsTipos).map(i => i.value).join(", ");
        let hiddenField = document.getElementById('itsDetalleHidden');
        if (!hiddenField) {
            hiddenField = document.createElement('input');
            hiddenField.type = 'hidden';
            hiddenField.name = 'ITS_Detalle';
            hiddenField.id = 'itsDetalleHidden';
            form.appendChild(hiddenField);
        }
        hiddenField.value = seleccionadas;
    }
});
