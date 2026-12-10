/* Соглашение и политика: оглавление из заголовков разделов и кнопка наверх. */
(() => {
  "use strict";

  const titles = [...document.querySelectorAll(".doc h2")];
  const list = document.createElement("ol");
  titles.forEach((title, i) => {
    title.id = `part-${i + 1}`;
    const link = document.createElement("a");
    link.href = `#${title.id}`;
    link.textContent = title.textContent.replace(/^\d+\.\s*/, "");
    const item = document.createElement("li");
    item.append(link);
    list.append(item);
  });
  const toc = document.createElement("nav");
  toc.className = "doc-toc";
  toc.setAttribute("aria-label", "Содержание");
  toc.append(list);
  document.querySelector(".doc__date").after(toc);

  const up = document.createElement("a");
  up.className = "btn btn--small doc-up";
  up.href = "#";
  up.textContent = "Наверх";
  document.body.append(up);
  const onScroll = () => up.classList.toggle("is-on", scrollY > 600);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
})();
