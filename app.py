from flask import Flask, render_template
from modules.formulario import formulario_bp
from modules.listado import listado_bp
from modules.captura import captura_bp
from modules.resultados import resultados_bp

app = Flask(__name__)

app.secret_key = "clave_super_segura"

# Registrar módulos (Blueprints)
app.register_blueprint(formulario_bp)
app.register_blueprint(listado_bp)
app.register_blueprint(captura_bp)
app.register_blueprint(resultados_bp)

@app.route('/')
def index():
    return render_template('index.html')

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
