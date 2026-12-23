(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })

    const tabUrl = tab.url;
    const ytBtn = document.createElement('button')

    ytBtn.textContent = "use to ytdlp"
    ytBtn.onclick = () => {
        chrome.runtime.sendMessage({ type: 'ytdl', url: tabUrl, tabId: tab.id })
        ytBtn.textContent = "Loading...."
        ytBtn.disabled = true
    }
    document.body.prepend(ytBtn)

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