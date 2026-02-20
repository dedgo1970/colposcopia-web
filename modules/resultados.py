# modules/resultados.py
from flask import Blueprint, render_template, request, jsonify, send_from_directory, current_app
import pandas as pd
import numpy as np, statistics
from PIL import Image
import re
import os

resultados_bp = Blueprint('resultados', __name__, template_folder='../templates', url_prefix='/resultados')

IMAGES_BASE = 'data/imagenes'
EXCEL_PATH = 'data/pacientes.xlsx'

@resultados_bp.route('/')
def resultados():
    # Listar pacientes desde Excel
    if not os.path.exists(EXCEL_PATH):
        pacientes = []
    else:
        df = pd.read_excel(EXCEL_PATH)
        df['Fecha_Evaluacion'] = pd.to_datetime(df['Fecha_Evaluacion'], errors='coerce')

        # Ordenar por fecha más reciente primero
        df = df.sort_values(by='Fecha_Evaluacion', ascending=False)
        pacientes = df.to_dict(orient='records')

    return render_template('resultados.html', pacientes=pacientes)


@resultados_bp.route('/datos_paciente')
def datos_paciente():
    paciente_id = request.args.get('paciente_id')
    folder = os.path.join(IMAGES_BASE, paciente_id)

    if not os.path.exists(folder):
        return jsonify({"imagenes": []})

    archivos = [f for f in os.listdir(folder) if f.lower().endswith('.png')]

    rois = []
    if os.path.exists(EXCEL_PATH):
        df = pd.read_excel(EXCEL_PATH)
        paciente_row = df[df['ID_Paciente'].astype(str) == paciente_id]
        if not paciente_row.empty:
            for i in range(1, 5):
                x = paciente_row.iloc[0].get(f'ROI{i}_x', None)
                y = paciente_row.iloc[0].get(f'ROI{i}_y', None)
                if pd.notna(x) and pd.notna(y):
                    rois.append({"x": int(x), "y": int(y)})


    imagenes = [{"ruta": f"/resultados/imagenes/{paciente_id}/{f}", "rois": rois} for f in sorted(archivos)]

    return jsonify({"imagenes": imagenes})


@resultados_bp.route('/imagenes/<paciente_id>/<filename>')
def imagenes(paciente_id, filename):
    return send_from_directory(os.path.join(IMAGES_BASE, paciente_id), filename)


# --- Función auxiliar: extrae número de serie y orden desde filename ---
def parse_serie_index(filename):
    # Busca Serie-01-XX o Serie-02-XX y devuelve ("Serie-01", XX)
    m = re.search(r'(Serie-\d{2})[-_]?(\d+)', filename, re.IGNORECASE)
    if not m:
        return (None, None)
    serie = m.group(1)
    idx = int(m.group(2))
    return serie, idx

# --- Función principal que calcula patrones ---
def calcular_patrones_para_paciente(paciente_id, window=12):
    """
    Lee las imágenes de data/imagenes/<paciente_id>/ y:
     - toma las 10 imágenes Serie-01-* como baseline
     - toma todas las Serie-02-* como post
     - para cada ROI (ROI1..ROI4) extrae la intensidad promedio de una ventana (window x window)
       centrada en la coordenada (ROIx,ROIy) tal como viene en el Excel
    Devuelve dict con estructuras listas para JSON.
    """
    folder = os.path.join(IMAGES_BASE, paciente_id)
    if not os.path.exists(folder):
        raise FileNotFoundError("Carpeta de imágenes no encontrada")

    # Listar archivos PNG
    archivos = [f for f in os.listdir(folder) if f.lower().endswith('.png')]
    # Separar por serie
    serie1_files = []
    serie2_files = []
    for f in archivos:
        s, idx = parse_serie_index(f)
        if s and idx is not None:
            if s.lower().startswith('serie-01'):
                serie1_files.append((idx, f))
            elif s.lower().startswith('serie-02'):
                serie2_files.append((idx, f))

    # Ordenar por índice
    serie1_files = [f for _, f in sorted(serie1_files, key=lambda x: x[0])]
    serie2_files = [f for _, f in sorted(serie2_files, key=lambda x: x[0])]

    # Cargar coordenadas de ROIs desde Excel (si existen)
    rois = []
    if os.path.exists(EXCEL_PATH):
        df = pd.read_excel(EXCEL_PATH)
        paciente_row = df[df['ID_Paciente'].astype(str) == paciente_id]
        if not paciente_row.empty:
            row = paciente_row.iloc[0]
            for i in range(1, 5):
                x_col = f'ROI{i}_x'
                y_col = f'ROI{i}_y'
                x = row.get(x_col, None)
                y = row.get(y_col, None)
                if pd.notna(x) and pd.notna(y):
                    rois.append({'x': int(x), 'y': int(y)})
                else:
                    rois.append(None)
        else:
            # No se encontró fila del paciente
            rois = [None, None, None, None]
    else:
        rois = [None, None, None, None]

    # Función para leer intens. promedio en ventana
    def intensidad_en_imagen(im_path, x, y, w=window):
        """
        Abre la imagen, convierte a escala de grises y retorna la media en la ventana w x w centrada en (x,y)
        Manejo de bordes: recorta límites.
        """
        with Image.open(im_path) as im:
            gray = im.convert('L')  # grayscale
            arr = np.array(gray, dtype=np.float32)
            H, W = arr.shape
            half = w // 2
            x0 = max(0, x - half)
            x1 = min(W, x + half + 1)
            y0 = max(0, y - half)
            y1 = min(H, y + half + 1)
            patch = arr[y0:y1, x0:x1]
            if patch.size == 0:
                return float('nan')
            return float(np.mean(patch))

    # --- Calcular baseline (media por ROI) usando Serie-01 ---
    # Si no hay 10 imágenes en Serie-01, tomamos las existentes (pero se recomienda 10)
    baseline_per_roi = []
    baseline_values_per_roi = []  # lista de listas
    for r in range(4):
        baseline_values_per_roi.append([])

    for fname in serie1_files:
        full = os.path.join(folder, fname)
        for i_roi, roi in enumerate(rois):
            if roi is None:
                baseline_values_per_roi[i_roi].append(np.nan)
            else:
                val = intensidad_en_imagen(full, roi['x'], roi['y'])
                baseline_values_per_roi[i_roi].append(val)

    # Calcular media baseline (media de las 10 imágenes) por ROI (ignorar NaN)
    for vals in baseline_values_per_roi:
        arr = np.array(vals, dtype=np.float32)
        if np.isnan(arr).all():
            baseline_per_roi.append(np.nan)
        else:
            baseline_per_roi.append(float(np.nanmean(arr)))

    # --- Calcular series post (Serie-02) por ROI ---
    series_post_per_roi = [[] for _ in range(4)]
    times = []  # indices de frames de serie-02
    for idx, fname in enumerate(serie2_files, start=1):
        times.append(idx)
        full = os.path.join(folder, fname)
        for i_roi, roi in enumerate(rois):
            if roi is None:
                series_post_per_roi[i_roi].append(np.nan)
            else:
                val = intensidad_en_imagen(full, roi['x'], roi['y'])
                series_post_per_roi[i_roi].append(val)

    # --- Calcular métricas --- (para cada ROI)
    resultados = {}
    for i in range(4):
        post = np.array(series_post_per_roi[i], dtype=np.float32)
        baseline = baseline_per_roi[i]
        if np.isnan(baseline):
            delta = [None]*len(post)
            percent_formula = [None]*len(post)
            percent_norm = [None]*len(post)
        else:
            delta = (post - baseline).tolist()
            # Fórmula: (post - mean(basal)) * 100
            percent_formula = (((post - baseline) / baseline) * 100).tolist()
            # Normalización relativa (si baseline != 0)
            if baseline != 0:
                percent_norm = (((post - baseline) / baseline) * 100).tolist()
            else:
                percent_norm = [None]*len(post)

        resultados[f'ROI{i+1}'] = {
            'baseline_mean': None if np.isnan(baseline) else float(baseline),
            'post_raw': [None if (x is None or np.isnan(x)) else float(x) for x in post],
            'delta': [None if x is None else float(x) for x in delta],
            'percent_formula': [None if x is None else float(x) for x in percent_formula],
            'percent_norm': [None if x is None else float(x) for x in percent_norm],
        }
    
    return {
        'paciente_id': paciente_id,
        'times': times,
        'rois': rois,
        'resultados': resultados
    }

# --- Ruta Flask que invoca el cálculo ---
@resultados_bp.route('/patrones')
def patrones():
    paciente_id = request.args.get('paciente_id')
    if not paciente_id:
        return jsonify({'success': False, 'message': 'paciente_id requerido'}), 400
    try:
        data = calcular_patrones_para_paciente(paciente_id, window=12)
        return jsonify({'success': True, 'data': data})
    except FileNotFoundError:
        return jsonify({'success': False, 'message': 'No se encontraron imágenes para ese paciente'}), 404
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500
    

# ------------------------------------------------------------
#  RUTA PARA GUARDAR REID Y SWEDE EN EL EXCEL
# ------------------------------------------------------------
@resultados_bp.route('/guardar_indices', methods=['POST'])
def guardar_indices():
    try:
        data = request.get_json()

        paciente_id = str(data.get("paciente_id"))
        if not paciente_id:
            return jsonify({"success": False, "message": "ID de paciente no recibido"}), 400

        # Valores Reid
        reid = data.get("reid", {})
        reid_margen = reid.get("margen")
        reid_color = reid.get("color")
        reid_vasos = reid.get("vasos")
        reid_yodo = reid.get("yodo")
        reid_total = reid.get("total")

        # Valores Swede
        swede = data.get("swede", {})
        swede_aceto = swede.get("aceto")
        swede_margenes = swede.get("margenes")
        swede_vasos = swede.get("vasos")
        swede_tamano = swede.get("tamano")
        swede_yodo = swede.get("yodo")
        swede_total = swede.get("total")


        # ---------------------------
        # Leer Excel
        # ---------------------------
        if not os.path.exists(EXCEL_PATH):
            return jsonify({"success": False, "message": "El archivo de pacientes no existe"}), 500

        df = pd.read_excel(EXCEL_PATH)

        # Buscar paciente
        if 'ID_Paciente' not in df.columns:
            return jsonify({"success": False, "message": "Excel sin columna ID_Paciente"}), 500

        mask = df['ID_Paciente'].astype(str) == paciente_id
        if not mask.any():
            return jsonify({"success": False, "message": "Paciente no encontrado en Excel"}), 404

        # ---------------------------
        # Insertar / actualizar datos
        # ---------------------------
        idx = df.index[mask][0]

        df.at[idx, 'Reid_Margen'] = reid_margen
        df.at[idx, 'Reid_Color'] = reid_color
        df.at[idx, 'Reid_Vasos'] = reid_vasos
        df.at[idx, 'Reid_Yodo'] = reid_yodo
        df.at[idx, 'Reid_Total'] = reid_total

        df.at[idx, 'Swede_Aceto'] = swede_aceto
        df.at[idx, 'Swede_Margenes'] = swede_margenes
        df.at[idx, 'Swede_Vasos'] = swede_vasos
        df.at[idx, 'Swede_Tamano'] = swede_tamano
        df.at[idx, 'Swede_Yodo'] = swede_yodo
        df.at[idx, 'Swede_Total'] = swede_total

        # Guardar
        df.to_excel(EXCEL_PATH, index=False)

        return jsonify({"success": True, "message": "Índices guardados correctamente"})

    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500


# Cargar índices del paciente
# Cargar índices del paciente
@resultados_bp.route('/obtener_indices/<paciente_id>', methods=['GET'])
def obtener_indices(paciente_id):
    try:
        paciente_id = str(paciente_id)

        # Leer Excel
        if not os.path.exists(EXCEL_PATH):
            return jsonify({"success": False, "message": "El archivo Excel no existe"}), 500

        df = pd.read_excel(EXCEL_PATH)

        if 'ID_Paciente' not in df.columns:
            return jsonify({"success": False, "message": "Excel sin columna ID_Paciente"}), 500

        # Buscar al paciente
        mask = df['ID_Paciente'].astype(str) == paciente_id
        if not mask.any():
            return jsonify({
                "success": True,
                "found": False,
                "message": "Paciente sin índices guardados"
            })

        row = df[mask].iloc[0]

        # Conversor seguro: int64 → int
        def safe_int(value):
            return None if pd.isna(value) else int(value)

        # Construir respuesta
        result = {
            "success": True,
            "found": True,
            "indices": {
                "reid": {
                    "margen": safe_int(row.get('Reid_Margen')),
                    "color": safe_int(row.get('Reid_Color')),
                    "vasos": safe_int(row.get('Reid_Vasos')),
                    "yodo": safe_int(row.get('Reid_Yodo')),
                    "total": safe_int(row.get('Reid_Total'))
                },
                "swede": {
                    "aceto": safe_int(row.get('Swede_Aceto')),
                    "margenes": safe_int(row.get('Swede_Margenes')),
                    "vasos": safe_int(row.get('Swede_Vasos')),
                    "tamano": safe_int(row.get('Swede_Tamano')),
                    "yodo": safe_int(row.get('Swede_Yodo')),
                    "total": safe_int(row.get('Swede_Total'))
                }
            }
        }

        return jsonify(result)

    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500
