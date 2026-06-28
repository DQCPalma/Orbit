const { Room, RoomEvent, Track } = window.LivekitClient || {};

const params = new URLSearchParams(location.search);
const roomName = params.get('room') || '';
const invite = params.get('invite') || '';
const $ = selector => document.querySelector(selector);
const state = { room: null, preview: null, mic: true, cam: true, startedAt: 0, timer: null };

if (!Room || !RoomEvent || !Track) throw new Error('Orbit Video could not load its meeting engine.');

function showError(message) { $('#roomError').textContent = message || ''; }
function initials(name) { return String(name || 'Guest').split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase(); }

async function startPreview() {
  if (state.preview) state.preview.getTracks().forEach(track => track.stop());
  if (!state.cam) { state.preview = null; $('#preview').srcObject = null; $('#previewEmpty').hidden = false; return; }
  try {
    state.preview = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    $('#preview').srcObject = state.preview;
    $('#previewEmpty').hidden = true;
  } catch {
    state.cam = false;
    updateDeviceButtons();
    $('#previewEmpty').hidden = false;
  }
}

function updateDeviceButtons() {
  $('#preMic').classList.toggle('active', state.mic); $('#preMic').setAttribute('aria-pressed', String(state.mic));
  $('#preCam').classList.toggle('active', state.cam); $('#preCam').setAttribute('aria-pressed', String(state.cam));
}

function participantTile(participant, local = false) {
  let tile = document.querySelector(`[data-participant="${CSS.escape(participant.identity)}"]`);
  if (!tile) {
    tile = document.createElement('article');
    tile.className = `participant-tile${local ? ' local' : ''}`;
    tile.dataset.participant = participant.identity;
    tile.innerHTML = `<div class="participant-placeholder"><span>${initials(participant.name || participant.identity)}</span></div><div class="participant-label">${participant.name || participant.identity}${local ? ' (You)' : ''}</div>`;
    $('#videoGrid').append(tile);
  }
  return tile;
}

function attachTrack(track, participant, local = false) {
  if (track.kind !== Track.Kind.Video) return;
  const tile = participantTile(participant, local);
  tile.querySelectorAll('video').forEach(video => video.remove());
  const element = track.attach();
  element.autoplay = true; element.playsInline = true;
  tile.prepend(element);
  const placeholder = tile.querySelector('.participant-placeholder');
  if (placeholder) placeholder.hidden = true;
}

function renderParticipants() {
  $('#videoGrid').innerHTML = '';
  const local = state.room.localParticipant;
  participantTile(local, true);
  local.trackPublications.forEach(publication => publication.track && attachTrack(publication.track, local, true));
  state.room.remoteParticipants.forEach(participant => {
    participantTile(participant);
    participant.trackPublications.forEach(publication => publication.track && attachTrack(publication.track, participant));
  });
}

function appendChat(name, text) {
  $('.chat-empty')?.remove();
  const item = document.createElement('div'); item.className = 'chat-message';
  const author = document.createElement('strong'); author.textContent = name;
  const copy = document.createElement('p'); copy.textContent = text;
  item.append(author, copy); $('#chatList').append(item); $('#chatList').scrollTop = $('#chatList').scrollHeight;
}

async function joinMeeting(name) {
  const response = await fetch('/api/orbit-video/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room: roomName, invite, name }) });
  const credentials = await response.json();
  if (!response.ok) throw new Error(credentials.error || 'Could not join this Orbit Video room.');
  if (!/^wss?:\/\//i.test(credentials.serverUrl || '')) throw new Error('Orbit Video is not configured with a valid LiveKit server URL.');
  state.preview?.getTracks().forEach(track => track.stop()); state.preview = null;
  const room = new Room({ adaptiveStream: true, dynacast: true }); state.room = room;
  room.on(RoomEvent.ParticipantConnected, renderParticipants);
  room.on(RoomEvent.ParticipantDisconnected, renderParticipants);
  room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => attachTrack(track, participant));
  room.on(RoomEvent.TrackUnsubscribed, renderParticipants);
  room.on(RoomEvent.DataReceived, (payload, participant) => appendChat(participant?.name || 'Guest', new TextDecoder().decode(payload)));
  room.on(RoomEvent.ConnectionQualityChanged, quality => { $('#quality').textContent = quality === 'excellent' ? 'Excellent connection' : `${quality} connection`; $('#quality').classList.toggle('good', quality === 'excellent' || quality === 'good'); });
  room.on(RoomEvent.Disconnected, () => location.reload());
  let connectionTimer;
  try {
    await Promise.race([
      room.connect(credentials.serverUrl, credentials.token),
      new Promise((_, reject) => {
        connectionTimer = setTimeout(() => reject(new Error('Orbit Video could not reach the meeting service. Please try again or ask the host to verify the LiveKit setup.')), 15000);
      })
    ]);
  } catch (error) {
    await room.disconnect().catch(() => {});
    throw error;
  } finally {
    clearTimeout(connectionTimer);
  }
  await room.localParticipant.setMicrophoneEnabled(state.mic);
  await room.localParticipant.setCameraEnabled(state.cam);
  $('#prejoin').hidden = true; $('#meeting').hidden = false; $('#roomTitle').textContent = 'Orbit Video';
  renderParticipants(); state.startedAt = Date.now();
  state.timer = setInterval(() => { const elapsed = Math.floor((Date.now() - state.startedAt) / 1000); $('#meetingClock').textContent = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`; }, 1000);
}

$('#displayName').addEventListener('input', event => { $('#previewName').textContent = event.target.value || 'Guest'; $('#previewEmpty span').textContent = initials(event.target.value); });
$('#preMic').onclick = () => { state.mic = !state.mic; updateDeviceButtons(); };
$('#preCam').onclick = async () => { state.cam = !state.cam; updateDeviceButtons(); await startPreview(); };
$('#joinForm').onsubmit = async event => {
  event.preventDefault();
  showError('');
  $('#joinButton').disabled = true;
  $('#joinButton').textContent = 'Joining...';
  try {
    await joinMeeting($('#displayName').value.trim());
  } catch (error) {
    const message = error?.message || String(error || '') || 'Orbit Video could not join this room. Please try again.';
    showError(message);
    $('#joinButton').disabled = false;
    $('#joinButton').textContent = 'Join Orbit Video';
    console.error('Orbit Video connection failed:', error);
  }
};
$('#micButton').onclick = async () => { state.mic = !state.mic; await state.room.localParticipant.setMicrophoneEnabled(state.mic); $('#micButton').classList.toggle('active', state.mic); };
$('#camButton').onclick = async () => { state.cam = !state.cam; await state.room.localParticipant.setCameraEnabled(state.cam); $('#camButton').classList.toggle('active', state.cam); renderParticipants(); };
$('#shareButton').onclick = async () => { const enabled = !state.room.localParticipant.isScreenShareEnabled; await state.room.localParticipant.setScreenShareEnabled(enabled); $('#shareButton').classList.toggle('active', enabled); renderParticipants(); };
$('#chatButton').onclick = () => { $('#meetingPanel').hidden = !$('#meetingPanel').hidden; };
$('#closePanel').onclick = () => { $('#meetingPanel').hidden = true; };
$('#chatForm').onsubmit = async event => { event.preventDefault(); const text = $('#chatInput').value.trim(); if (!text) return; await state.room.localParticipant.publishData(new TextEncoder().encode(text), { reliable: true }); appendChat('You', text); $('#chatInput').value = ''; };
$('#copyInvite').onclick = async () => { await navigator.clipboard.writeText(location.href); $('#copyInvite').textContent = 'Copied'; setTimeout(() => $('#copyInvite').textContent = 'Copy invite', 1400); };
$('#leaveButton').onclick = async () => { clearInterval(state.timer); await state.room.disconnect(); location.href = '/'; };
window.addEventListener('beforeunload', () => { state.preview?.getTracks().forEach(track => track.stop()); state.room?.disconnect(); });

if (!roomName || !invite) showError('This Orbit Video link is incomplete. Ask the host for a new invitation.');
else startPreview();
