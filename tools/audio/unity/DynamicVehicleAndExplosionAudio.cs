using System.Collections;
using UnityEngine;
using UnityEngine.Audio;

namespace BlackStar.Audio
{
    /// <summary>
    /// Handles RPM-scaled engine loops, obstacle-triggered traffic horn honks,
    /// and distance-based low-pass explosion blasts with AudioMixer ducking.
    /// </summary>
    public class DynamicVehicleAndExplosionAudio : MonoBehaviour
    {
        [Header("Mixer & Ducking")]
        public AudioMixer masterMixer;
        public string duckParamName = "RadioVolumeDb";
        public string masterLowPassParam = "MasterLowPassHz";

        [Header("Vehicle Engine")]
        public AudioSource engineSource;
        public float minPitch = 0.68f;
        public float maxPitch = 2.05f;
        public float idleVolume = 0.25f;
        public float maxVolume = 0.62f;

        [Header("Horn & Explosions")]
        public AudioClip hornClip;
        public AudioClip explosionClip;
        public float hornCooldown = 2.4f;

        private float _lastHornTime = -99f;
        private Coroutine _duckRoutine;

        public void UpdateEngineRpm(float speedRatio, bool isBoostActive)
        {
            if (engineSource == null) return;
            float clamped = Mathf.Clamp01(speedRatio);
            // Simulated 5-speed automatic gear shift sawtooth
            float gearScaled = Mathf.Min(4.99f, clamped * 4.99f);
            float gearFrac = gearScaled - Mathf.Floor(gearScaled);
            float rpm = clamped < 0.04f ? 0.05f : 0.35f + gearFrac * 0.65f;

            float targetPitch = Mathf.Lerp(minPitch, maxPitch, rpm) + (isBoostActive ? 0.28f : 0f);
            engineSource.pitch = Mathf.Lerp(engineSource.pitch, targetPitch, Time.deltaTime * 8f);
            engineSource.volume = Mathf.Lerp(idleVolume, maxVolume, rpm) + (isBoostActive ? 0.12f : 0f);
        }

        public void TryPlayTrafficHorn(Vector3 worldPos)
        {
            if (hornClip == null || Time.time - _lastHornTime < hornCooldown) return;
            _lastHornTime = Time.time;
            AudioSource.PlayClipAtPoint(hornClip, worldPos, 0.72f);
        }

        /// <summary>Phase 4 explosion blast: distance low-pass + concussive radio/master duck.</summary>
        public void PlayExplosion(Vector3 explosionPos, Transform listener)
        {
            if (explosionClip == null || listener == null) return;

            float dist = Vector3.Distance(explosionPos, listener.position);
            float proximity = Mathf.Clamp01(1f - dist / 110f);
            float cutoffHz = Mathf.Lerp(420f, 18000f, proximity * proximity);

            var go = new GameObject("ExplosionAudio_Temp");
            go.transform.position = explosionPos;
            var src = go.AddComponent<AudioSource>();
            src.clip = explosionClip;
            src.spatialBlend = 0.85f;
            src.minDistance = 8f;
            src.maxDistance = 120f;
            src.volume = Mathf.Lerp(0.18f, 1.0f, proximity);

            var lp = go.AddComponent<AudioLowPassFilter>();
            lp.cutoffFrequency = cutoffHz;

            src.Play();
            Destroy(go, explosionClip.length + 0.3f);

            if (proximity > 0.35f && masterMixer != null)
            {
                if (_duckRoutine != null) StopCoroutine(_duckRoutine);
                _duckRoutine = StartCoroutine(DuckMixerRoutine(proximity));
            }
        }

        private IEnumerator DuckMixerRoutine(float proximity)
        {
            float duckDb = Mathf.Lerp(-3f, -14f, proximity);
            float muffleHz = Mathf.Lerp(4800f, 1300f, proximity);

            masterMixer.SetFloat(duckParamName, duckDb);
            masterMixer.SetFloat(masterLowPassParam, muffleHz);

            float t = 0f;
            const float recoverDur = 0.85f;
            while (t < recoverDur)
            {
                t += Time.deltaTime;
                float k = t / recoverDur;
                masterMixer.SetFloat(duckParamName, Mathf.Lerp(duckDb, 0f, k));
                masterMixer.SetFloat(masterLowPassParam, Mathf.Lerp(muffleHz, 18000f, k));
                yield return null;
            }
            masterMixer.SetFloat(duckParamName, 0f);
            masterMixer.SetFloat(masterLowPassParam, 18000f);
        }
    }
}
