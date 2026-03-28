import bcrypt from "bcryptjs";

const ROUNDS = 10;

/** Băm mật khẩu bằng bcrypt với 10 vòng salt. Kết quả lưu vào DB thay cho plain text. */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

/** So sánh mật khẩu plain với hash đã lưu. Trả `true` nếu khớp. */
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
