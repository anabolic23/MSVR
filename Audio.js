'use strict';

const Audio = {
    ctx: null,
    buffer: null,
    source: null,
    gain: null,
    filter: null,
    panner: null,

    filterEnabled: true,
    isPlaying: false,

    filterFreq: 2000.0,   // Hz - shelf corner
    filterGain: 12.0,     // dB - boost above corner

    // Build the AudioContext lazily on first user gesture.
    ensureCtx() {
        if (this.ctx) return;
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();

        this.gain = this.ctx.createGain();
        this.gain.gain.value = 1.0;

        this.filter = this.ctx.createBiquadFilter();
        this.filter.type = 'highshelf';                 // <- Variant 19
        this.filter.frequency.value = this.filterFreq;
        this.filter.gain.value = this.filterGain;

        this.panner = this.ctx.createPanner();
        this.panner.panningModel  = 'HRTF';
        this.panner.distanceModel = 'inverse';
        this.panner.refDistance   = 1.0;
        this.panner.maxDistance   = 100.0;
        this.panner.rolloffFactor = 1.0;


        this.rewire();
        this.panner.connect(this.ctx.destination);
    },

    // (Re)connect the chain depending on filterEnabled.
    rewire() {
        if (!this.ctx) return;
        try { this.gain.disconnect();   } catch(_) {}
        try { this.filter.disconnect(); } catch(_) {}

        if (this.filterEnabled) {
            this.gain.connect(this.filter);
            this.filter.connect(this.panner);
        } else {
            this.gain.connect(this.panner);
        }
    },

    // Decode an ArrayBuffer (from <input type=file> or fetch) into an AudioBuffer.
    async loadFromArrayBuffer(arrayBuf) {
        this.ensureCtx();
        this.buffer = await this.ctx.decodeAudioData(arrayBuf);
    },

    async loadFromUrl(url) {
        this.ensureCtx();
        const r = await fetch(url);
        const buf = await r.arrayBuffer();
        this.buffer = await this.ctx.decodeAudioData(buf);
    },

    play() {
        if (!this.ctx || !this.buffer) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();

        // BufferSource is single-use; create a new one each time.
        if (this.source) { try { this.source.stop(); } catch(_) {} }
        this.source = this.ctx.createBufferSource();
        this.source.buffer = this.buffer;
        this.source.loop = true;
        this.source.connect(this.gain);
        this.source.start(0);
        this.isPlaying = true;
    },

    stop() {
        if (this.source) {
            try { this.source.stop(); } catch(_) {}
            this.source.disconnect();
            this.source = null;
        }
        this.isPlaying = false;
    },

    setFilterEnabled(on) {
        this.filterEnabled = !!on;
        this.rewire();
    },

    setFilterFreq(hz) {
        this.filterFreq = hz;
        if (this.filter) this.filter.frequency.value = hz;
    },

    setFilterGain(db) {
        this.filterGain = db;
        if (this.filter) this.filter.gain.value = db;
    },

    setSourcePosition(x, y, z) {
        if (!this.panner) return;
        // Both new and legacy APIs exist; AudioParam form when present.
        if (this.panner.positionX) {
            this.panner.positionX.value = x;
            this.panner.positionY.value = y;
            this.panner.positionZ.value = z;
        } else {
            this.panner.setPosition(x, y, z);
        }
    }
};

window.Audio_CGW = Audio;
