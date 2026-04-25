const { ipcRenderer } = require('electron');
const path = require('path');

class MusicPlayer {
  constructor() {
    this.audioPlayer = document.getElementById('audio-player');
    this.playlist = [];
    this.currentIndex = -1;
    this.isPlaying = false;
    
    this.initElements();
    this.initEventListeners();
  }

  initElements() {
    this.trackTitle = document.getElementById('track-title');
    this.trackArtist = document.getElementById('track-artist');
    this.progressBar = document.getElementById('progress-bar');
    this.currentTimeEl = document.getElementById('current-time');
    this.durationEl = document.getElementById('duration');
    this.btnPlayPause = document.getElementById('btn-play-pause');
    this.btnPrev = document.getElementById('btn-prev');
    this.btnNext = document.getElementById('btn-next');
    this.btnAddFiles = document.getElementById('btn-add-files');
    this.volumeSlider = document.getElementById('volume-slider');
    this.playlistContainer = document.getElementById('playlist-container');
  }

  initEventListeners() {
    this.btnAddFiles.addEventListener('click', () => this.selectFiles());
    this.btnPlayPause.addEventListener('click', () => this.togglePlayPause());
    this.btnPrev.addEventListener('click', () => this.playPrevious());
    this.btnNext.addEventListener('click', () => this.playNext());

    this.audioPlayer.addEventListener('timeupdate', () => this.updateProgress());
    this.audioPlayer.addEventListener('loadedmetadata', () => this.updateDuration());
    this.audioPlayer.addEventListener('ended', () => this.onTrackEnd());

    this.progressBar.addEventListener('input', (e) => {
      const time = (e.target.value / 100) * this.audioPlayer.duration;
      this.audioPlayer.currentTime = time;
    });

    this.volumeSlider.addEventListener('input', (e) => {
      this.audioPlayer.volume = e.target.value / 100;
    });

    this.audioPlayer.volume = this.volumeSlider.value / 100;

    document.addEventListener('keydown', (e) => {
      switch(e.code) {
        case 'Space':
          e.preventDefault();
          this.togglePlayPause();
          break;
        case 'ArrowLeft':
          if (this.audioPlayer.currentTime > 0) {
            this.audioPlayer.currentTime -= 5;
          }
          break;
        case 'ArrowRight':
          this.audioPlayer.currentTime += 5;
          break;
        case 'ArrowUp':
          e.preventDefault();
          this.volumeSlider.value = Math.min(100, parseInt(this.volumeSlider.value) + 5);
          this.audioPlayer.volume = this.volumeSlider.value / 100;
          break;
        case 'ArrowDown':
          e.preventDefault();
          this.volumeSlider.value = Math.max(0, parseInt(this.volumeSlider.value) - 5);
          this.audioPlayer.volume = this.volumeSlider.value / 100;
          break;
      }
    });
  }

  async selectFiles() {
    const result = await ipcRenderer.invoke('select-audio-files');
    
    if (!result.canceled && result.filePaths.length > 0) {
      this.addFilesToPlaylist(result.filePaths);
    }
  }

  addFilesToPlaylist(filePaths) {
    for (const filePath of filePaths) {
      const fileName = path.basename(filePath);
      const track = {
        path: filePath,
        name: fileName,
        title: this.removeExtension(fileName),
        duration: null
      };
      this.playlist.push(track);
    }
    this.renderPlaylist();
    
    if (this.currentIndex === -1 && this.playlist.length > 0) {
      this.loadTrack(0);
    }
  }

  removeExtension(fileName) {
    return fileName.replace(/\.[^/.]+$/, '');
  }

  renderPlaylist() {
    if (this.playlist.length === 0) {
      this.playlistContainer.innerHTML = `
        <div class="empty-playlist">
          <p>播放列表为空</p>
          <p class="hint">点击上方"添加音乐文件"按钮添加音乐</p>
        </div>
      `;
      return;
    }

    let html = '';
    this.playlist.forEach((track, index) => {
      const isActive = index === this.currentIndex;
      html += `
        <div class="playlist-item ${isActive ? 'active' : ''}" data-index="${index}">
          <span class="track-number">${index + 1}</span>
          <div class="track-details">
            <div class="track-name">${track.title}</div>
          </div>
          <span class="track-duration">${track.duration || '--:--'}</span>
        </div>
      `;
    });

    this.playlistContainer.innerHTML = html;

    const items = this.playlistContainer.querySelectorAll('.playlist-item');
    items.forEach(item => {
      item.addEventListener('click', () => {
        const index = parseInt(item.dataset.index);
        this.loadTrack(index);
        this.play();
      });
    });
  }

  loadTrack(index) {
    if (index < 0 || index >= this.playlist.length) return;

    this.currentIndex = index;
    const track = this.playlist[index];
    
    this.audioPlayer.src = `file://${track.path}`;
    this.trackTitle.textContent = track.title;
    this.trackArtist.textContent = `第 ${index + 1} 首，共 ${this.playlist.length} 首`;
    
    this.renderPlaylist();
    this.highlightCurrentTrack();
  }

  highlightCurrentTrack() {
    const items = this.playlistContainer.querySelectorAll('.playlist-item');
    items.forEach((item, index) => {
      if (index === this.currentIndex) {
        item.classList.add('active');
        item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        item.classList.remove('active');
      }
    });
  }

  togglePlayPause() {
    if (this.playlist.length === 0) {
      this.selectFiles();
      return;
    }

    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  play() {
    if (this.currentIndex === -1) {
      this.loadTrack(0);
    }
    this.audioPlayer.play();
    this.isPlaying = true;
    this.btnPlayPause.textContent = '⏸️';
  }

  pause() {
    this.audioPlayer.pause();
    this.isPlaying = false;
    this.btnPlayPause.textContent = '▶️';
  }

  playPrevious() {
    if (this.playlist.length === 0) return;
    
    let newIndex = this.currentIndex - 1;
    if (newIndex < 0) {
      newIndex = this.playlist.length - 1;
    }
    
    this.loadTrack(newIndex);
    if (this.isPlaying) {
      this.play();
    }
  }

  playNext() {
    if (this.playlist.length === 0) return;
    
    let newIndex = this.currentIndex + 1;
    if (newIndex >= this.playlist.length) {
      newIndex = 0;
    }
    
    this.loadTrack(newIndex);
    if (this.isPlaying) {
      this.play();
    }
  }

  updateProgress() {
    if (this.audioPlayer.duration) {
      const progress = (this.audioPlayer.currentTime / this.audioPlayer.duration) * 100;
      this.progressBar.value = progress;
      this.currentTimeEl.textContent = this.formatTime(this.audioPlayer.currentTime);
    }
  }

  updateDuration() {
    this.durationEl.textContent = this.formatTime(this.audioPlayer.duration);
    
    if (this.playlist[this.currentIndex]) {
      this.playlist[this.currentIndex].duration = this.formatTime(this.audioPlayer.duration);
      this.renderPlaylist();
    }
  }

  formatTime(seconds) {
    if (isNaN(seconds)) return '0:00';
    
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  onTrackEnd() {
    if (this.currentIndex < this.playlist.length - 1) {
      this.playNext();
    } else {
      this.isPlaying = false;
      this.btnPlayPause.textContent = '▶️';
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new MusicPlayer();
});
