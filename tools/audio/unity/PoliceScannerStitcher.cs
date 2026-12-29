using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Audio;

namespace BlackStar.Audio
{
    /// <summary>
    /// GTA: San Andreas-style Police Scanner Stitcher.
    /// Listens to WantedLevelManager / crime events and queues
    /// [Intro] + [Crime] + [Vehicle/Suspect] + [District] clips over a static bed.
    /// </summary>
    public class PoliceScannerStitcher : MonoBehaviour
    {
        [Header("Mixer Routing")]
        public AudioSource voiceSource;
        public AudioSource staticBedSource;
        public AudioMixerGroup scannerMixerGroup;

        [Header("Scanner Fragments (from generate_game_voices.py)")]
        public AudioClip[] introClips;
        public AudioClip[] crimeClips;
        public AudioClip[] vehicleClips;
        public AudioClip[] districtClips;
        public AudioClip squelchClick;

        [Header("Timing")]
        public float interClipGap = 0.14f;
        public float calloutCooldown = 8.0f;

        private readonly Queue<AudioClip> _queue = new Queue<AudioClip>();
        private bool _isPlaying;
        private float _lastCalloutTime = -99f;

        private void Awake()
        {
            if (voiceSource != null && scannerMixerGroup != null)
                voiceSource.outputAudioMixerGroup = scannerMixerGroup;
            if (staticBedSource != null)
            {
                staticBedSource.loop = true;
                staticBedSource.spatialBlend = 0f;
                if (scannerMixerGroup != null)
                    staticBedSource.outputAudioMixerGroup = scannerMixerGroup;
            }
        }

        /// <summary>Trigger a stitched callout when wanted level rises or a major crime occurs.</summary>
        public void EnqueueCrimeCallout(int crimeIndex, int vehicleIndex, int districtIndex)
        {
            if (Time.time - _lastCalloutTime < calloutCooldown) return;
            _lastCalloutTime = Time.time;

            PushRandom(introClips);
            PushByIndexOrRandom(crimeClips, crimeIndex);
            PushByIndexOrRandom(vehicleClips, vehicleIndex);
            PushByIndexOrRandom(districtClips, districtIndex);

            if (!_isPlaying && _queue.Count > 0)
                StartCoroutine(PlayQueueRoutine());
        }

        private void PushRandom(AudioClip[] pool)
        {
            if (pool != null && pool.Length > 0)
                _queue.Enqueue(pool[Random.Range(0, pool.Length)]);
        }

        private void PushByIndexOrRandom(AudioClip[] pool, int index)
        {
            if (pool == null || pool.Length == 0) return;
            if (index >= 0 && index < pool.Length)
                _queue.Enqueue(pool[index]);
            else
                _queue.Enqueue(pool[Random.Range(0, pool.Length)]);
        }

        private IEnumerator PlayQueueRoutine()
        {
            _isPlaying = true;
            if (staticBedSource != null && staticBedSource.clip != null)
                staticBedSource.Play();

            while (_queue.Count > 0)
            {
                var clip = _queue.Dequeue();
                if (clip != null && voiceSource != null)
                {
                    voiceSource.clip = clip;
                    voiceSource.Play();
                    yield return new WaitForSeconds(clip.length + interClipGap);
                }
            }

            if (squelchClick != null && voiceSource != null)
            {
                voiceSource.PlayOneShot(squelchClick, 0.65f);
                yield return new WaitForSeconds(squelchClick.length);
            }

            if (staticBedSource != null)
                staticBedSource.Stop();

            _isPlaying = false;
        }
    }
}
