from flask import Flask, jsonify

from database import init_db
from routes.auth import auth_bp
from routes.chatbot import chatbot_bp
from routes.dashboard import dashboard_bp
from routes.focus import focus_bp
from routes.mood import mood_bp
from routes.progress import progress_bp
from routes.tasks import tasks_bp


def create_app():
    app = Flask(__name__)
    app.register_blueprint(auth_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(tasks_bp)
    app.register_blueprint(mood_bp)
    app.register_blueprint(focus_bp)
    app.register_blueprint(chatbot_bp)
    app.register_blueprint(progress_bp)

    @app.errorhandler(404)
    def not_found(_error):
        return jsonify({"error": "Not found."}), 404

    init_db()
    return app


app = create_app()


if __name__ == "__main__":
    app.run(debug=True, port=5000)
