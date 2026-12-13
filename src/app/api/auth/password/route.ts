import {getCurrentUser,hashPassword,verifyPassword} from "@/lib/auth";
import {prisma} from "@/lib/prisma";

const fail=(error:string,status=400)=>Response.json({error},{status});
export async function POST(request:Request){
  if(!request.headers.get("content-type")?.startsWith("application/json"))return fail("Yêu cầu không hợp lệ.",415);
  try{
    const user=await getCurrentUser();
    if(!user?.passwordHash || user.isBot)return fail("Vui lòng đăng nhập lại.",401);
    const minimum=user.username.toLowerCase()==="lewis"?4:8;
    const {current,next,confirm}=await request.json();
    if(typeof current!=="string"||!current||typeof next!=="string"||next.trim().length<minimum||Buffer.byteLength(next)>72)
      return fail(`Mật khẩu mới cần ít nhất ${minimum} ký tự và tối đa 72 byte.`);
    if(next!==confirm)return fail("Hai lần nhập mật khẩu mới chưa khớp.");
    if(!await verifyPassword(current,user.passwordHash))return fail("Mật khẩu hiện tại chưa đúng.",403);
    if(await verifyPassword(next,user.passwordHash))return fail("Hãy chọn mật khẩu khác mật khẩu hiện tại.");
    const result=await prisma.user.updateMany({where:{id:user.id,passwordHash:user.passwordHash},data:{passwordHash:await hashPassword(next)}});
    if(!result.count)return fail("Mật khẩu đã thay đổi. Vui lòng thử lại.",409);
    return Response.json({ok:true});
  }catch{return fail("Không thể đổi mật khẩu. Vui lòng thử lại.",500)}
}
