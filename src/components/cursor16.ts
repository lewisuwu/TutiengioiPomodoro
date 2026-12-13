const cache = new Map<string, HTMLImageElement>();
export function framesFor(art: string, size: string) {
  const n = size === "48" ? 48 : size === "80" ? 80 : 64;
  return [0, 1, 2, 3].map((i) => ({
    url: "/cursors/" + Number(art.slice(5)) + "-" + n + "-" + i + ".png",
    point: n / 2,
  }));
}
export function warm(art: string, size: string) {
  return framesFor(art, size).map(({ url, point }) => {
    let image = cache.get(url);
    if (!image) {
      image = new Image();
      image.src = url;
      cache.set(url, image);
    }
    return { css: 'url("' + url + '") ' + point + " " + point, image };
  });
}
export function cursorError() {
  if (document.getElementById("pointerAlert")) return;
  const message = document.createElement("div");
  message.id = "pointerAlert";
  message.role = "status";
  message.textContent = "Không tải được mẫu này. Đang dùng chuột hệ thống.";
  document.body.append(message);
  message.animate(
    [{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }],
    4400,
  ).onfinish = () => message.remove();
}
