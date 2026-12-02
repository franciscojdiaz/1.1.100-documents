/** Error de negocio con el código HTTP que debe devolver la API. */
export class ServiceError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 413,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}
