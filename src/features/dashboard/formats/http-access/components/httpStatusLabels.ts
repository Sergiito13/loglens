const httpCodes: Partial<Record<number, string>> = {
  100: 'Continuar', 101: 'Cambio de protocolo', 103: 'Indicaciones tempranas',
  200: 'Correcta', 201: 'Creado', 202: 'Aceptada', 204: 'Sin contenido', 206: 'Contenido parcial',
  301: 'Redirección permanente', 302: 'Encontrado', 303: 'Ver otro recurso', 304: 'No modificado',
  307: 'Redirección temporal', 308: 'Redirección permanente',
  400: 'Solicitud incorrecta', 401: 'No autenticado', 403: 'Prohibido', 404: 'No encontrado',
  405: 'Método no permitido', 408: 'Tiempo de espera agotado', 409: 'Conflicto',
  410: 'Recurso retirado', 413: 'Contenido demasiado grande', 422: 'Contenido no procesable', 429: 'Demasiadas peticiones',
  500: 'Error interno del servidor', 501: 'No implementado', 502: 'Puerta de enlace incorrecta',
  503: 'Servicio no disponible', 504: 'Tiempo de espera de la puerta de enlace agotado',
};

export default httpCodes;
