from flask import Blueprint, render_template, jsonify, request
import pandas as pd
from urllib.parse import unquote
import shutil
import os

listado_bp = Blueprint('listado', __name__, template_folder='../templates', url_prefix='/listado')

EXCEL_PATH = 'data/pacientes.xlsx'
CARPETAS_PATH = os.path.join('data', 'imagenes')


@listado_bp.route('/')
def listado():
    if not os.path.exists(EXCEL_PATH):
        pacientes = []
    else:
        df = pd.read_excel(EXCEL_PATH)
        pacientes = df.to_dict(orient='records')
    return render_template('listado.html', pacientes=pacientes)

# Ruta para eliminar paciente
@listado_bp.route('/eliminar_paciente', methods=['DELETE'])
def eliminar_paciente():
    id_paciente = request.args.get('id')
    if not id_paciente:
        return jsonify({'success': False, 'message': 'No se proporcionó ID del paciente'})

    try:
        if not os.path.exists(EXCEL_PATH):
            return jsonify({'success': False, 'message': 'No hay pacientes registrados'})

        df = pd.read_excel(EXCEL_PATH)

        if id_paciente not in df['ID_Paciente'].astype(str).values:
            return jsonify({'success': False, 'message': 'Paciente no encontrado'})

        # 1) Eliminar del Excel
        df = df[df['ID_Paciente'].astype(str) != id_paciente]
        df.to_excel(EXCEL_PATH, index=False)

        # 2) Eliminar carpeta del paciente
        carpeta_paciente = os.path.join(CARPETAS_PATH, str(id_paciente))

        if os.path.exists(carpeta_paciente):
            shutil.rmtree(carpeta_paciente)

        return jsonify({'success': True, 'message': f'Paciente {id_paciente} eliminado correctamente'})

    except Exception as e:
        return jsonify({'success': False, 'message': f'Error: {str(e)}'})