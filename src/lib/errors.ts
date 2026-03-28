/** Lỗi nghiệp vụ có thể trả về client. Middleware `errorHandler` bắt class này và serialize ra JSON. */
export class AppError extends Error {
  /**
   * @param statusCode - HTTP status trả về client (vd. 400, 401, 404, 409).
   * @param message    - Thông báo lỗi tiếng Việt hiển thị cho user.
   * @param code       - Mã lỗi ổn định (string) để frontend map, vd. "NOT_FOUND", "VALIDATION".
   */
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code?: string
  ) {
    super(message);
    this.name = "AppError";
  }
}
