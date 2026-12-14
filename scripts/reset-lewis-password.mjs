import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const password = process.env.LEWIS_NEW_PASSWORD;

  if (!process.env.DATABASE_URL) {
    throw new Error("Thiếu DATABASE_URL. Không thể kết nối cơ sở dữ liệu.");
  }

  if (typeof password !== "string" || password.length < 4) {
    throw new Error(
      "Đặt LEWIS_NEW_PASSWORD với tối thiểu 4 ký tự trước khi chạy lệnh.",
    );
  }

  if (Buffer.byteLength(password) > 72) {
    throw new Error("Mật khẩu mới không được vượt quá 72 byte.");
  }

  const lewis = await prisma.user.findFirst({
    where: {
      username: { equals: "lewis", mode: "insensitive" },
      isBot: false,
    },
    select: { id: true, username: true },
  });

  if (!lewis) {
    throw new Error(
      "Không tìm thấy tài khoản Lewis. Lệnh đã dừng và không tạo tài khoản mới.",
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const updated = await prisma.user.updateMany({
    where: { id: lewis.id, username: lewis.username, isBot: false },
    data: { passwordHash },
  });

  if (updated.count !== 1) {
    throw new Error("Không thể cập nhật duy nhất tài khoản Lewis.");
  }

  console.log(`Đã đổi mật khẩu cho tài khoản ${lewis.username}.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
