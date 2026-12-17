const mobile = /iPhone|iPod|iPad|Android|Mobile|Silk\/|Tablet/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints>1)
if (mobile) {
  document.body.innerHTML='<main id="unsupported"><p>Sorry, this game isn’t supported on mobile. Please use a PC.</p></main>'
} else {
  import('./main').catch(error=>{
    console.error(error)
    const notice = document.getElementById('startup-error')!
    document.body.replaceChildren(notice)
    notice.hidden = false
    if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
      notice.querySelector('p')!.textContent = 'The game couldn’t load. Check that the local server is running, then try again.'
    }
    const retry = notice.querySelector('button')!
    retry.onclick = () => location.reload()
    retry.focus()
  })
}
