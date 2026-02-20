# modules/captura.py
from flask import Blueprint, render_template, jsonify, request
import pandas as pd
import os
from datetime import datetime
import base64

captura_bp = Blueprint('captura', __name__, template_folder='../templates', url_prefix='/captura')

EXCEL_PATH = 'data/pacientes.xlsx'

@captura_bp.route('/')
def captura():
    if not os.path.exists(EXCEL_PATH):
        pacientes = []
    else:
        df = pd.read_excel(EXCEL_PATH)
        # Convertir la fecha a datetime
        df['Fecha_Evaluacion'] = pd.to_datetime(df['Fecha_Evaluacion'], errors='coerce')

        # Fecha de hoy (solo AAAA-MM-DD)
        hoy = datetime.now().date()

        # Nueva columna: verdadero si es del día actual
        df['EsHoy'] = df['Fecha_Evaluacion'].dt.date == hoy

        # Ordenar si quieres mantener el orden
        df = df.sort_values(by='Fecha_Evaluacion', ascending=False)

        pacientes = df.to_dict(orient='records')
    return render_template('captura.html', pacientes=pacientes)

@captura_bp.route('/guardar', methods=['POST'])
def guardar_imagenes():
    try:
        data = request.get_json()
        paciente_id = data.get('paciente_id')
        imagenes = data.get('imagenes', [])

        if not paciente_id or not imagenes:
            return jsonify({'success': False, 'message': 'Paciente o imágenes no válidas'})

        # Crear carpeta del paciente
        folder_path = os.path.join('data', 'imagenes', paciente_id)
        os.makedirs(folder_path, exist_ok=True)

        # 🔥 Borrar archivos viejos antes de guardar los nuevos
        for archivo in os.listdir(folder_path):
            archivo_path = os.path.join(folder_path, archivo)
            if os.path.isfile(archivo_path):
                os.remove(archivo_path)


        # Guardar imágenes .png con el tipo en el nombre
        for i, img_info in enumerate(imagenes):
            # img_info es un diccionario: { "tipo": "normal" | "verde", "data": "data:image/png;base64,..." }
            tipo = img_info.get("tipo", "desconocido")
            img_b64 = img_info.get("data", "")

            if not img_b64.startswith("data:image"):
                continue  # si algo viene mal, lo ignoramos

            img_data = img_b64.split(',')[1]  # quitar encabezado base64
            img_bytes = base64.b64decode(img_data)

            filename = f"{paciente_id.split('-')[0]}--{tipo}--{datetime.now().strftime('%d-%m-%y--%H-%M')}.png"
            filepath = os.path.join(folder_path, filename)

            with open(filepath, "wb") as f:
                f.write(img_bytes)

        return jsonify({'success': True, 'message': 'Imágenes guardadas correctamente'})

    except Exception as e:
        return jsonify({'success': False, 'message': f'Error al guardar imágenes: {str(e)}'})

# modules/captura.py (agregar al final del archivo)
@captura_bp.route('/guardar_rois', methods=['POST'])
def guardar_rois():
    try:
        data = request.get_json()
        paciente_id = data.get('paciente_id')
        rois = data.get('rois', [])  # Lista de 4 elementos, cada uno: {"x":..., "y":...}

        if not paciente_id or len(rois) != 4:
            return jsonify({'success': False, 'message': 'Paciente o ROIs no válidas'})

        if not os.path.exists(EXCEL_PATH):
            return jsonify({'success': False, 'message': 'Archivo de pacientes no encontrado'})

        df = pd.read_excel(EXCEL_PATH)

        if paciente_id not in df['ID_Paciente'].astype(str).values:
            return jsonify({'success': False, 'message': 'Paciente no encontrado'})

        # Añadir columnas de ROI si no existen
        for i in range(1, 5):
            if f'ROI{i}_x' not in df.columns:
                df[f'ROI{i}_x'] = None
            if f'ROI{i}_y' not in df.columns:
                df[f'ROI{i}_y'] = None

        # Actualizar coordenadas
        for idx, roi in enumerate(rois, start=1):
            df.loc[df['ID_Paciente'].astype(str) == paciente_id, f'ROI{idx}_x'] = roi['x']
            df.loc[df['ID_Paciente'].astype(str) == paciente_id, f'ROI{idx}_y'] = roi['y']

        # Guardar cambios
        df.to_excel(EXCEL_PATH, index=False)

        return jsonify({'success': True, 'message': 'ROIs guardadas correctamente'})

    except Exception as e:
        return jsonify({'success': False, 'message': f'Error al guardar ROIs: {str(e)}'})


@captura_bp.route('/guardar_prueba', methods=['POST'])
def guardar_prueba():
    try:
        data = request.get_json()
        paciente_id = data.get('paciente_id')
        fotos = data.get('fotos', [])

        base_dir = os.path.join('data', 'imagenes', paciente_id)
        os.makedirs(base_dir, exist_ok=True)

        for foto in fotos:
            nombre_archivo = f"{foto['nombre']}.png"
            ruta = os.path.join(base_dir, nombre_archivo)
            img_data = foto['dataURL'].split(',')[1]
            with open(ruta, "wb") as f:
                f.write(base64.b64decode(img_data))

        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"success": False, "message": str(e)})

@captura_bp.route('/verificar_fotos')
def verificar_fotos():
    try:
        paciente_id = request.args.get("paciente_id")

        if not paciente_id:
            return jsonify({"tiene_fotos": False, "cantidad": 0})

        # Ruta donde guardas las imágenes del paciente
        folder_path = os.path.join('data', 'imagenes', paciente_id)

        # Si no existe → no tiene fotos
        if not os.path.exists(folder_path):
            return jsonify({"tiene_fotos": False, "cantidad": 0})

        # Contar imágenes .png
        archivos = [f for f in os.listdir(folder_path) if f.lower().endswith('.png')]

        return jsonify({
            "tiene_fotos": len(archivos) > 0,
            "cantidad": len(archivos)
        })

    except Exception as e:
        return jsonify({"tiene_fotos": False, "cantidad": 0, "error": str(e)})


@captura_bp.route('/guardar_yodo_lugol', methods=['POST'])
def guardar_yodo_lugol():
    try:
        data = request.get_json()
        paciente_id = data.get("paciente_id")
        imagen_base64 = data.get("imagen")

        if not paciente_id or not imagen_base64:
            return jsonify({'success': False, 'message': 'Datos incompletos'})

        # Carpeta del paciente (sin subcarpetas)
        folder_path = os.path.join('data', 'imagenes', paciente_id)
        os.makedirs(folder_path, exist_ok=True)

        # Procesar base64
        if "," not in imagen_base64:
            return jsonify({'success': False, 'message': 'Base64 inválido'})

        header, encoded = imagen_base64.split(',', 1)
        img_bytes = base64.b64decode(encoded)

        # Nombre uniforme a tus otras imágenes
        timestamp = datetime.now().strftime('%d-%m-%y--%H-%M-%S')
        filename = f"{paciente_id.split('-')[0]}--lugol--{timestamp}.png"

        filepath = os.path.join(folder_path, filename)

        with open(filepath, "wb") as f:
            f.write(img_bytes)

        return jsonify({'success': True, 'message': 'Imagen de Lugol guardada correctamente'})

    except Exception as e:
        return jsonify({'success': False, 'message': f'Error al guardar Yodo Lugol: {str(e)}'})
