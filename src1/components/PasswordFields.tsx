"use client";
import {useState,type InputHTMLAttributes,type FormEvent} from "react";
import {Eye,EyeOff,KeyRound} from "lucide-react";

export function PasswordField(props:InputHTMLAttributes<HTMLInputElement>){
  const [visible,toggle]=useState(false);
  const Icon=visible?EyeOff:Eye;
  const label=visible?"Ẩn mật khẩu":"Hiện mật khẩu";
  return <div className="secret-field">
    <input {...props} type={visible?"text":"password"} spellCheck={false} autoCapitalize="none"/>
    <button type="button" aria-controls={props.id} aria-label={label} title={label} disabled={props.disabled}
      onClick={()=>toggle(v=>!v)}><Icon size={19}/></button>
  </div>
}

export function PasswordSettings({minimum}:{minimum:number}){
  const [busy,setBusy]=useState(false);
  const [message,tell]=useState("");
  const [generation,reset]=useState(0);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    const form=event.currentTarget;
    const values=Object.fromEntries(new FormData(form));
    if(values.next!==values.confirm){tell("Hai lần nhập mật khẩu mới chưa khớp.");return}
    setBusy(true);tell("");
    try{
      const res=await fetch("/api/auth/password",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(values)});
      const data=await res.json();
      if(!res.ok){tell(data.error||"Không thể đổi mật khẩu.");return}
      form.reset();reset(n=>n+1);tell("Đã đổi mật khẩu. Lần đăng nhập sau hãy dùng mật khẩu mới.");
    }catch{tell("Chưa nhận được xác nhận từ máy chủ. Hãy kiểm tra kết nối.")}
    finally{setBusy(false)}
  }
  return <details className="surface password-settings">
    <summary><KeyRound size={18}/> Đổi mật khẩu</summary>
    <form className="stack-md" onSubmit={submit} key={generation}>
      <small>Mật khẩu mới cần ít nhất {minimum} ký tự, tối đa 72 byte. Các phiên đang đăng nhập vẫn hoạt động.</small>
      {["current","next","confirm"].map((name,i)=><div className="field-group" key={name}>
        <label className="field-label" htmlFor={"pwd-"+name}>{["Mật khẩu hiện tại","Mật khẩu mới","Nhập lại mật khẩu mới"][i]}</label>
        <PasswordField className="input" name={name} id={"pwd-"+name} required disabled={busy} minLength={i?minimum:1} autoComplete={i?"new-password":"current-password"}/>
      </div>)}
      <button className="btn btn-primary" disabled={busy}>{busy?"Đang lưu…":"Lưu mật khẩu mới"}</button>
      <div role="status">{message}</div>
    </form>
  </details>
}
