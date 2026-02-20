from flask import Blueprint, render_template, request, redirect, url_for, flash
import pandas as pd
from datetime import datetime
import os

formulario_bp = Blueprint('formulario', __name__, template_folder='../templates', url_prefix='/formulario')

EXCEL_PATH = 'data/pacientes.xlsx'

@formulario_bp.route('/', methods=['GET', 'POST'])
def formulario():
    if request.method == 'POST':
        # Datos de identificación
        nombre = request.form['nombre']
        apellido_p = request.form['apellido_p']
        apellido_m = request.form['apellido_m']
        fecha_nac = datetime.strptime(request.form['fecha_nac'], '%Y-%m-%d')
        edad = int((datetime.now() - fecha_nac).days / 365.25)
        now = datetime.now()
        hhmm = now.strftime("%H%M")
        now = datetime.now()
        iniciales = f"{(nombre[0] if nombre else 'N').upper()}" \
                f"{(apellido_p[0] if apellido_p else 'N').upper()}" \
                f"{(apellido_m[0] if apellido_m else 'N').upper()}"
        fecha_str = now.strftime("%d-%m-%y")
        hora_str = now.strftime("%H-%M")
        paciente_id = f"{iniciales}--{fecha_str}--{hora_str}"
        
        # Antecedentes gineco-obstétricos
        g = request.form.get('gestaciones', 0)
        p = request.form.get('partos', 0)
        a = request.form.get('abortos', 0)
        fum = request.form.get('fum')
        ultima_citologia = request.form.get('ultima_citologia')
        vida_sexual = request.form.get('vida_sexual') == 'on'
        its = request.form.get('its') == 'on'
        # Tomar todos los ITS seleccionados como lista
        its_detalle_list = request.form.getlist('its_tipo')
        its_detalle = ', '.join(its_detalle_list) if its else 0
        metodo = request.form.get('metodo')
        tabaquismo = request.form.get('tabaquismo', 'No')
        alcohol = request.form.get('alcohol', 'No')
        motivo = request.form.get('motivo')
        fecha_eval = datetime.now().strftime('%Y-%m-%d %H:%M')

        # Crear carpeta data si no existe
        os.makedirs('data', exist_ok=True)

        # Leer Excel existente
        try:
            df = pd.read_excel(EXCEL_PATH)
        except FileNotFoundError:
            df = pd.DataFrame()

        # Crear nuevo registro
        nuevo = {
            'ID_Paciente': paciente_id,
            'Nombre': nombre,
            'Apellido_Paterno': apellido_p,
            'Apellido_Materno': apellido_m,
            'Fecha_Nacimiento': fecha_nac.strftime('%Y-%m-%d'),
            'Edad': edad,
            'Gestaciones': g,
            'Partos': p,
            'Abortos': a,
            'FUM': fum,
            'Ultima_Citologia': ultima_citologia,
            'Vida_Sexual': vida_sexual,
            'ITS': its,
            'ITS_Detalle': its_detalle,
            'Metodo_Anticonceptivo': metodo,
            'Tabaquismo': tabaquismo,
            'Alcohol': alcohol,
            'Motivo': motivo,
            'Fecha_Evaluacion': fecha_eval  # Columna al final
        }

        # Crear nuevo registro como DataFrame de 1 fila
        nuevo_df = pd.DataFrame([nuevo])

        # Concatenar con el DataFrame existente
        df = pd.concat([df, nuevo_df], ignore_index=True)

        # Reordenar columnas para que Fecha_Evaluacion quede al final
        cols = [c for c in df.columns if c != 'Fecha_Evaluacion'] + ['Fecha_Evaluacion']
        df = df[cols]

        # Guardar Excel
        df.to_excel(EXCEL_PATH, index=False)


        cols = [c for c in df.columns if c != 'Fecha_Evaluacion'] + ['Fecha_Evaluacion']
        df = df[cols]
        df.to_excel(EXCEL_PATH, index=False)
    
        flash('Paciente agregado correctamente ✅')
        

        return redirect(url_for('formulario.formulario'))

    return render_template('formulario.html')
