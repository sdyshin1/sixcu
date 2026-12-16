const notice = document.querySelector('dialog');
// 준비 중인 메뉴는 데이터 요청 없이 안내만 보여 준다.
document.querySelectorAll('[data-plan]').forEach(button => {
  button.addEventListener('click', () => {
    notice.querySelector('p').textContent = button.dataset.plan + ' · 현재 준비 중입니다.';
    notice.showModal();
  });
});
function markMenu() {
  const current = location.hash || '#home';
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', markMenu);
markMenu();
