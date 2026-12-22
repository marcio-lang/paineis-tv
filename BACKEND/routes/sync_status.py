from flask import Blueprint, current_app, jsonify, request


def create_sync_status_blueprint(get_sync_status_callback, auth_decorator=None):
    blueprint = Blueprint('sync_status', __name__)

    def sync_status():
        try:
            limit = request.args.get('limit', default=10, type=int)
            return jsonify(get_sync_status_callback(limit_history=limit))
        except Exception as exc:
            current_app.logger.exception('Falha ao consultar status de sincronizacao: %s', exc)
            return jsonify({'error': 'Falha ao consultar status de sincronizacao'}), 500

    view_func = auth_decorator(sync_status) if auth_decorator else sync_status
    blueprint.add_url_rule('/api/sync-status', endpoint='sync_status', view_func=view_func, methods=['GET'])

    return blueprint
