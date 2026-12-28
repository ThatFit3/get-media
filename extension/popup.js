(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })

    const tabUrl = tab.url;
    const ytBtn = document.getElementById('ytbtn')
    const ytForm = document.getElementById('ytform')
    const ytCancelBtn = document.getElementById('ytcancel')

    ytBtn.onclick = () => {
        ytForm.style.display = "block"
        ytBtn.textContent = "Choose your format"
        ytBtn.disabled = true
    }
    
    ytCancelBtn.onclick = () => {
        ytForm.style.display = "none"
        ytBtn.textContent = "Youtube vid?"
        ytBtn.disabled = false
    }
    
    ytForm.addEventListener('submit', (e) =>{
        e.preventDefault()
        
        const format = ytForm.elements['ytdl-format'].value
        console.log(tabUrl)
        if(format === 'video'){
            chrome.runtime.sendMessage({ type: 'ytdl-video', url: tabUrl, tabId: tab.id })
        }else if (format === 'audio'){
            chrome.runtime.sendMessage({ type: 'ytdl-audio', url: tabUrl, tabId: tab.id })
        }
    })

    const items = await chrome.runtime.sendMessage({ type: 'list', tabId: tab.id })
    const list = document.getElementById('list')
    if (!items.length) return
    list.textContent = ''
    for (const item of items){
        const row = document.createElement('div')
        row.style.cssText = 'padding: 6px 0; border-bottom: 1px solid #ddd'
        row.textContent = `[${item.kind}] ${item.filename}`
        const btn = document.createElement('button')
        btn.textContent = item.downloadable ? "Download" : "cant mb"
        btn.disabled = !item.downloadable
        btn.style.marginLeft = '8px'
        btn.onclick = () => chrome.runtime.sendMessage({ type: 'download', item })
        row.append(btn)
        list.append(row)
    }
})()