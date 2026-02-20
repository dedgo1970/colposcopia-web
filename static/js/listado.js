// === listado_pacientes.js ===

$(document).ready(function () {
  const tabla = $('#tablaPacientes').DataTable({
    pageLength: 10,
    lengthChange: false,
    info: false,
    ordering: true,
    paging: true,
    searching: true,
    scrollX: true,
    fixedHeader: true,
    language: {
      paginate: { previous: "←", next: "→" },
      zeroRecords: "No se encontraron pacientes"
    }
  });

  // 🔍 Buscador personalizado
  $('#buscadorPacientes').on('keyup', function () {
    tabla.search(this.value).draw();
  });

  // ✏️ Acción Editar (solo muestra el ID por ahora)
  $('#tablaPacientes').on('click', '.editar', function () {
    const id = $(this).data('id');
    alertify.prompt(
      'Editar Paciente',
      `Funcionalidad en desarrollo (ID: ${id})`,
      '',
      function (evt, value) {
        alertify.success('Guardado');
      },
      function () {
        alertify.error('Cancelado');
      }
    );
  });

  $('#tablaPacientes').on('click', '.eliminar', function () {
  const id = $(this).data('id');

  alertify.confirm(
    'Eliminar Paciente',
    `¿Está seguro de eliminar al paciente con ID: ${id}?`,
    function () {
      fetch(`/listado/eliminar_paciente?id=${encodeURIComponent(id)}`, { method: 'DELETE' })

        .then(res => res.json())
        .then(data => {
          if (data.success) {
            alertify.success(data.message);
            const row = $(`button.eliminar[data-id="${id}"]`).closest('tr');
            $('#tablaPacientes').DataTable().row(row).remove().draw();
          } else {
            alertify.error(data.message);
          }
        })
        .catch(() => alertify.error('Error al eliminar el paciente'));
    },
    function () {
      alertify.message('Operación cancelada');
    }
  );
});

});
