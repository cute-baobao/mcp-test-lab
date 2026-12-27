let timer;
document.addEventListener("click", async (event) => {
  const b = event.target.closest(".command button");
  if (!b) return;
  const code = b.previousElementSibling,
    notice = document.getElementById("notice"),
    zh = document.documentElement.lang === "zh-CN";
  try {
    await navigator.clipboard.writeText(code.textContent);
    document.dispatchEvent(new Event("command-copied"));
    notice.textContent = zh ? "已复制命令" : "Command copied";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(code);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(range);
    notice.textContent = zh
      ? "已选中，请手动复制"
      : "Selected. Copy with Ctrl+C or ⌘C.";
  }
  clearTimeout(timer);
  timer = setTimeout(() => (notice.textContent = ""), 2300);
});
