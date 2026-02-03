// Popup Script - 3-Mode Management

document.addEventListener('DOMContentLoaded', async () => {
  // Elements
  const tabs = document.querySelectorAll('.tab');
  const linksPanel = document.getElementById('links-panel');
  const downloadedPanel = document.getElementById('downloaded-panel');
  const schedulePanel = document.getElementById('schedule-panel');

  const linksList = document.getElementById('links-list');
  const downloadedList = document.getElementById('downloaded-list');
  const scheduleList = document.getElementById('schedule-list');

  const linksCount = document.getElementById('links-count');
  const downloadedCount = document.getElementById('downloaded-count');
  const scheduleCount = document.getElementById('schedule-count');

  const downloadAllBtn = document.getElementById('download-all-btn');
  const clearLinksBtn = document.getElementById('clear-links-btn');
  const toggleSchedulingBtn = document.getElementById('toggle-scheduling');
  const nextPostTime = document.getElementById('next-post-time');
  const statusBadge = document.getElementById('status-badge');

  // Icons
  const DELETE_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>`;
  const CHECK_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`;
  const LINK_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"/></svg>`;
  const VIDEO_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z"/></svg>`;

  let countdownInterval = null;
  let schedulingStartTime = null;

  // Tab switching
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      const tabName = tab.dataset.tab;
      linksPanel.classList.toggle('active', tabName === 'links');
      downloadedPanel.classList.toggle('active', tabName === 'downloaded');
      schedulePanel.classList.toggle('active', tabName === 'schedule');
    });
  });

  // Load all data
  async function loadData() {
    try {
      // Get saved links
      const linksResponse = await chrome.runtime.sendMessage({ action: 'getSavedLinks' });
      const links = linksResponse.links || [];
      linksCount.textContent = links.length;
      renderLinks(links);

      // Get downloaded videos and schedule
      const videosResponse = await chrome.runtime.sendMessage({ action: 'getDownloadedVideos' });
      const downloadedVideos = videosResponse.downloadedVideos || [];
      const scheduledQueue = videosResponse.scheduledQueue || [];
      const isScheduling = videosResponse.isScheduling || false;

      downloadedCount.textContent = downloadedVideos.length;
      scheduleCount.textContent = scheduledQueue.length;

      renderDownloaded(downloadedVideos);
      renderSchedule(scheduledQueue);
      updateSchedulingUI(isScheduling);

      // Get download status
      const statusResponse = await chrome.runtime.sendMessage({ action: 'getDownloadStatus' });
      updateDownloadStatus(statusResponse.isDownloading);

    } catch (error) {
      console.error('Failed to load data:', error);
    }
  }

  // Render saved links
  function renderLinks(links) {
    if (links.length === 0) {
      linksList.innerHTML = `
        <div class="empty-state">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
            <path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z"/>
          </svg>
          <p>No links saved</p>
          <span>Visit Instagram and click the save button on reels</span>
        </div>
      `;
      return;
    }

    linksList.innerHTML = links.map((link, index) => `
      <div class="list-item" data-index="${index}">
        <div class="item-icon">${LINK_ICON}</div>
        <div class="item-info">
          <div class="item-title">Reel ${index + 1}</div>
          <div class="item-meta">${formatDate(link.savedAt)}</div>
        </div>
        <button class="btn-icon btn-delete" data-action="delete-link" data-index="${index}">
          ${DELETE_ICON}
        </button>
      </div>
    `).join('');

    // Add event listeners
    linksList.querySelectorAll('.btn-delete').forEach(btn => {
      btn.addEventListener('click', () => deleteLink(parseInt(btn.dataset.index)));
    });
  }

  // Render downloaded videos
  function renderDownloaded(videos) {
    if (videos.length === 0) {
      downloadedList.innerHTML = `
        <div class="empty-state">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
            <path d="M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z"/>
          </svg>
          <p>No videos downloaded</p>
          <span>Download links from the first tab</span>
        </div>
      `;
      return;
    }

    downloadedList.innerHTML = videos.map((video, index) => `
      <div class="list-item" data-index="${index}">
        <div class="item-icon">${VIDEO_ICON}</div>
        <div class="item-info">
          <div class="item-title">${video.filename}</div>
          <div class="item-meta">${formatDate(video.downloadedAt)}</div>
        </div>
        <button class="btn-icon btn-approve" data-action="approve" data-index="${index}" title="Add to schedule">
          ${CHECK_ICON}
        </button>
      </div>
    `).join('');

    // Add event listeners
    downloadedList.querySelectorAll('.btn-approve').forEach(btn => {
      btn.addEventListener('click', () => approveVideo(parseInt(btn.dataset.index)));
    });
  }

  // Render schedule queue
  function renderSchedule(queue) {
    if (queue.length === 0) {
      scheduleList.innerHTML = `
        <div class="empty-state">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
            <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/>
          </svg>
          <p>No scheduled posts</p>
          <span>Approve videos from the Downloaded tab</span>
        </div>
      `;
      return;
    }

    scheduleList.innerHTML = queue.map((video, index) => `
      <div class="list-item ${video.status}" data-index="${index}">
        <div class="item-icon">${VIDEO_ICON}</div>
        <div class="item-info">
          <div class="item-title">${video.filename}</div>
          <div class="item-meta">${getStatusText(video.status, index)}</div>
        </div>
      </div>
    `).join('');
  }

  function getStatusText(status, index) {
    switch (status) {
      case 'approved': return index === 0 ? 'Next in queue' : `Position ${index + 1}`;
      case 'posting': return 'Posting now...';
      case 'posted': return 'Posted ✓';
      case 'failed': return 'Failed - will retry';
      default: return status;
    }
  }

  // Update scheduling UI
  function updateSchedulingUI(isScheduling) {
    if (isScheduling) {
      toggleSchedulingBtn.classList.add('active');
      toggleSchedulingBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h12v12H6z"/></svg> Stop`;
      statusBadge.classList.add('active');
      statusBadge.querySelector('.status-text').textContent = 'Scheduling';
      startCountdown();
    } else {
      toggleSchedulingBtn.classList.remove('active');
      toggleSchedulingBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> Start`;
      statusBadge.classList.remove('active');
      statusBadge.querySelector('.status-text').textContent = 'Idle';
      stopCountdown();
    }
  }

  // Update download status
  function updateDownloadStatus(isDownloading) {
    if (isDownloading) {
      downloadAllBtn.disabled = true;
      downloadAllBtn.textContent = 'Downloading...';
      statusBadge.classList.add('active');
      statusBadge.querySelector('.status-text').textContent = 'Downloading';
    } else {
      downloadAllBtn.disabled = false;
      downloadAllBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg> Download All`;
    }
  }

  // Delete a saved link
  async function deleteLink(index) {
    await chrome.runtime.sendMessage({ action: 'removeSavedLink', index });
    loadData();
  }

  // Approve video for scheduling
  async function approveVideo(index) {
    await chrome.runtime.sendMessage({ action: 'approveForScheduling', index });
    loadData();
  }

  // Download all links
  downloadAllBtn.addEventListener('click', async () => {
    downloadAllBtn.disabled = true;
    downloadAllBtn.textContent = 'Downloading...';

    const response = await chrome.runtime.sendMessage({ action: 'startFastDLDownloads' });

    if (response.success) {
      downloadAllBtn.textContent = '✓ Downloaded!';
      downloadAllBtn.style.background = 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)';
      setTimeout(() => {
        downloadAllBtn.disabled = false;
        downloadAllBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg> Download All`;
        downloadAllBtn.style.background = '';
        loadData();
      }, 2000);
    } else {
      downloadAllBtn.textContent = response.error || 'Error';
      downloadAllBtn.style.background = 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)';
      setTimeout(() => {
        downloadAllBtn.disabled = false;
        downloadAllBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg> Download All`;
        downloadAllBtn.style.background = '';
      }, 3000);
    }
  });

  // Clear all links
  clearLinksBtn.addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ action: 'clearSavedLinks' });
    loadData();
  });

  // Toggle scheduling
  toggleSchedulingBtn.addEventListener('click', async () => {
    const data = await chrome.storage.local.get(['isScheduling']);
    if (data.isScheduling) {
      await chrome.runtime.sendMessage({ action: 'stopScheduling' });
    } else {
      await chrome.runtime.sendMessage({ action: 'startScheduling' });
    }
    loadData();
  });

  // Countdown functions
  function startCountdown() {
    stopCountdown();
    chrome.storage.local.get(['lastScheduledTime'], (data) => {
      schedulingStartTime = data.lastScheduledTime ? new Date(data.lastScheduledTime).getTime() : Date.now();
      countdownInterval = setInterval(updateCountdown, 1000);
      updateCountdown();
    });
  }

  function stopCountdown() {
    if (countdownInterval) clearInterval(countdownInterval);
    nextPostTime.textContent = '--:--';
  }

  function updateCountdown() {
    if (!schedulingStartTime) return;
    const elapsed = Date.now() - schedulingStartTime;
    const remaining = 3600000 - (elapsed % 3600000);
    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    nextPostTime.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  // Format date
  function formatDate(isoString) {
    const date = new Date(isoString);
    const diff = Date.now() - date;
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return date.toLocaleDateString();
  }

  // Initial load
  await loadData();

  // Refresh every 3 seconds
  setInterval(loadData, 3000);
});
