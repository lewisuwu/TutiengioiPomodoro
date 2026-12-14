export type SubjectIconKey =
  | "code"
  | "math"
  | "physics"
  | "chemistry"
  | "language"
  | "economics"
  | "law"
  | "design"
  | "event"
  | "book";

function foldText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export function resolveSubjectIconKey(
  courseCode?: string,
  name?: string,
  kind?: "exam" | "event"
): SubjectIconKey {
  if (kind === "event" && !courseCode) return "event";

  const code = (courseCode ?? "").trim().toUpperCase();
  const title = foldText(name ?? "");

  if (
    /^(IT|CS|SE|CE|CO|IS|AI|DS|CNTT|INT|ELT|ET|EE)/.test(code) ||
    /(lap trinh|tin hoc|may tinh|phan mem|mang|du lieu|thuat toan|co so du lieu|he dieu hanh|tri tue nhan tao|software|computer|algorithm|database|web|network)/.test(
      title
    )
  ) {
    return "code";
  }

  if (
    /^(MI|MA|MT|MAT|STAT|TOAN)/.test(code) ||
    /(toan|giai tich|dai so|xac suat|thong ke|phuong trinh|hinh hoc|calculus|algebra|probability|math)/.test(
      title
    )
  ) {
    return "math";
  }

  if (
    /^(PH|PHY|ME|EMEC|VL)/.test(code) ||
    /(vat ly|co hoc|dien tu|quang hoc|nhiet|physics|mechanics|circuit|electronic)/.test(
      title
    )
  ) {
    return "physics";
  }

  if (
    /^(CH|BF|BIO|CHEM|HOA|SH)/.test(code) ||
    /(hoa hoc|sinh hoc|hoa dai cuong|huu co|vo co|di truyen|chemistry|biology)/.test(
      title
    )
  ) {
    return "chemistry";
  }

  if (
    /^(FL|EN|ENG|JP|CN|FR|KR|NN|TA)/.test(code) ||
    /(tieng anh|tieng nhat|tieng trung|tieng han|tieng phap|ngoai ngu|english|ielts|toeic|japanese|chinese)/.test(
      title
    )
  ) {
    return "language";
  }

  if (
    /^(EM|EC|ECON|FIN|ACC|MGT|BUS|KT|QT)/.test(code) ||
    /(kinh te|quan tri|tai chinh|ke toan|marketing|thuong mai|economics|finance|accounting|management)/.test(
      title
    )
  ) {
    return "economics";
  }

  if (
    /^(SSH|LAW|POL|PHIL|MLN|HCM|PL)/.test(code) ||
    /(triet hoc|phap luat|kinh te chinh tri|tu tuong|lich su|chu nghia|law|politics|history|philosophy)/.test(
      title
    )
  ) {
    return "law";
  }

  if (
    /^(AR|ARC|DES|ART|KTU)/.test(code) ||
    /(kien truc|my thuat|thiet ke|do hoa|ve ky thuat|design|architecture|graphics)/.test(
      title
    )
  ) {
    return "design";
  }

  if (
    !courseCode &&
    /(hoi thao|nghi le|khai giang|bao cao|nop|deadline|su kien|hop|event|seminar|holiday)/.test(
      title
    )
  ) {
    return "event";
  }

  return "book";
}
