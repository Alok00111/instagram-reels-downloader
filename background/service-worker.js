// Background Service Worker for Instagram Reel Downloader

// Configuration
const CONFIG = {
    downloadFolder: 'instagram_reels',
    schedulingInterval: 60 * 60 * 1000, // 1 hour
    fastDLUrl: 'https://fastdl.app/'  // FastDL website
};

let isDownloading = false;
let downloadCount = 0;

// Initialize extension state
chrome.runtime.onInstalled.addListener(async () => {
    console.log('Instagram Reel Downloader installed');
    const data = await chrome.storage.local.get(['downloadCount']);
    downloadCount = data.downloadCount || 0;

    await chrome.storage.local.set({
        savedLinks: [],
        downloadedVideos: [],
        scheduledQueue: [],
        isScheduling: false,
        downloadCount: downloadCount,
        fastdlLinks: [],
        fastdlIndex: 0
    });
});

// Handle messages
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {

    if (request.action === 'getSavedLinks') {
        chrome.storage.local.get(['savedLinks'], (data) => {
            sendResponse({ links: data.savedLinks || [] });
        });
        return true;
    }

    if (request.action === 'downloadVideo') {
        chrome.downloads.download({
            url: request.url,
            filename: request.filename || 'video.mp4',
            saveAs: false
        }, (downloadId) => {
            if (chrome.runtime.lastError) {
                console.error('Download error:', chrome.runtime.lastError);
                sendResponse({ success: false, error: chrome.runtime.lastError.message });
            } else {
                console.log('Download started, id:', downloadId);
                sendResponse({ success: true, downloadId });
            }
        });
        return true;
    }

    if (request.action === 'clearSavedLinks') {
        chrome.storage.local.set({ savedLinks: [] })
            .then(() => sendResponse({ success: true }));
        return true;
    }

    if (request.action === 'removeSavedLink') {
        removeSavedLink(request.index)
            .then(() => sendResponse({ success: true }))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'startFastDLDownloads') {
        startFastDLDownloads()
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'fastDLComplete') {
        handleFastDLComplete(request.success, request.downloaded, request.total)
            .then(() => sendResponse({ success: true }));
        return true;
    }

    if (request.action === 'getDownloadedVideos') {
        chrome.storage.local.get(['downloadedVideos', 'scheduledQueue', 'isScheduling'], (data) => {
            sendResponse(data);
        });
        return true;
    }

    if (request.action === 'approveForScheduling') {
        approveForScheduling(request.index)
            .then(() => sendResponse({ success: true }))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'startScheduling') {
        startScheduling()
            .then(() => sendResponse({ success: true }))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'stopScheduling') {
        stopScheduling()
            .then(() => sendResponse({ success: true }))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'twitterPostComplete') {
        if (sender.tab && sender.tab.id) {
            chrome.tabs.remove(sender.tab.id).catch(() => { });
        }
        handleTwitterPostComplete(request.success)
            .then(() => sendResponse({ success: true }));
        return true;
    }

    if (request.action === 'getDownloadStatus') {
        sendResponse({ isDownloading });
        return true;
    }
});

// Remove saved link
async function removeSavedLink(index) {
    const data = await chrome.storage.local.get(['savedLinks']);
    const savedLinks = data.savedLinks || [];
    if (index >= 0 && index < savedLinks.length) {
        savedLinks.splice(index, 1);
        await chrome.storage.local.set({ savedLinks });
    }
}

// Start FastDL downloads
async function startFastDLDownloads() {
    if (isDownloading) {
        return { success: false, error: 'Already downloading' };
    }

    const data = await chrome.storage.local.get(['savedLinks']);
    const savedLinks = data.savedLinks || [];

    if (savedLinks.length === 0) {
        return { success: false, error: 'No links to download' };
    }

    isDownloading = true;

    // Extract URLs
    const urls = savedLinks.map(link => typeof link === 'string' ? link : link.url);

    // Store links for FastDL script to process
    await chrome.storage.local.set({
        fastdlLinks: urls,
        fastdlIndex: 0
    });

    // Open FastDL in a new tab
    await chrome.tabs.create({
        url: CONFIG.fastDLUrl,
        active: true
    });

    return { success: true, message: 'Opening FastDL...' };
}

// Handle FastDL completion
async function handleFastDLComplete(success, downloaded, total) {
    console.log(`FastDL complete: ${downloaded}/${total}`);
    isDownloading = false;

    if (success && downloaded > 0) {
        const data = await chrome.storage.local.get(['downloadedVideos', 'downloadCount', 'savedLinks']);
        let downloadedVideos = data.downloadedVideos || [];
        let count = data.downloadCount || 0;
        const savedLinks = data.savedLinks || [];

        // Add to downloaded list
        for (let i = 0; i < downloaded; i++) {
            count++;
            downloadedVideos.push({
                id: count,
                filename: `${count}.mp4`,
                sourceUrl: savedLinks[i]?.url || savedLinks[i] || 'unknown',
                downloadedAt: new Date().toISOString(),
                status: 'pending'
            });
        }

        // Clear saved links
        await chrome.storage.local.set({
            savedLinks: [],
            downloadedVideos,
            downloadCount: count,
            fastdlLinks: [],
            fastdlIndex: 0
        });
    }
}

// Approve for scheduling
async function approveForScheduling(index) {
    const data = await chrome.storage.local.get(['downloadedVideos', 'scheduledQueue']);
    const downloadedVideos = data.downloadedVideos || [];
    const scheduledQueue = data.scheduledQueue || [];

    if (index >= 0 && index < downloadedVideos.length) {
        const video = downloadedVideos[index];
        video.status = 'approved';
        scheduledQueue.push(video);
        downloadedVideos.splice(index, 1);
        await chrome.storage.local.set({ downloadedVideos, scheduledQueue });
    }
}

// Start scheduling
async function startScheduling() {
    await chrome.storage.local.set({ isScheduling: true });
    chrome.alarms.create('postScheduler', { delayInMinutes: 0, periodInMinutes: 60 });
    await postNextVideo();
}

// Stop scheduling
async function stopScheduling() {
    await chrome.storage.local.set({ isScheduling: false });
    chrome.alarms.clear('postScheduler');
}

// Handle alarm
chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === 'postScheduler') {
        const data = await chrome.storage.local.get(['isScheduling']);
        if (data.isScheduling) await postNextVideo();
    }
});

// Post next video
async function postNextVideo() {
    const data = await chrome.storage.local.get(['scheduledQueue', 'isScheduling']);
    if (!data.isScheduling) return;

    const queue = data.scheduledQueue || [];
    if (queue.length === 0) {
        await stopScheduling();
        return;
    }

    queue[0].status = 'posting';
    await chrome.storage.local.set({ scheduledQueue: queue, currentlyPosting: queue[0] });

    await chrome.tabs.create({
        url: 'https://twitter.com/compose/tweet',
        active: true
    });
}

// Handle Twitter post complete
async function handleTwitterPostComplete(success) {
    const data = await chrome.storage.local.get(['scheduledQueue']);
    const queue = data.scheduledQueue || [];

    if (queue.length > 0) {
        if (success) {
            queue.shift();
        } else {
            queue[0].status = 'failed';
            queue.push(queue.shift());
        }
        await chrome.storage.local.set({
            scheduledQueue: queue,
            currentlyPosting: null,
            lastScheduledTime: new Date().toISOString()
        });
    }
}

console.log('Service worker loaded');
