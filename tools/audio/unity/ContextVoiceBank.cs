using System.Collections.Generic;
using UnityEngine;

namespace BlackStar.Audio
{
    public enum VoiceBarkCategory
    {
        Greet,
        Bump,
        Flee,
        Carjack,
        Chatter,
        Taunt,
        ReplyPositive,
        ReplyNegative,
        Hurt,
        MegaphoneWarning
    }

    /// <summary>
    /// Attaches to the Player or any NPC. Plays distance-culled 3D voice barks
    /// with global + per-character cooldowns so crowds never overlap into noise.
    /// Pair with uLipSync (AudioSource -> uLipSync -> SkinnedMeshRenderer) for jaw animation.
    /// </summary>
    [RequireComponent(typeof(AudioSource))]
    public class ContextVoiceBank : MonoBehaviour
    {
        [Header("Archetype & Clips")]
        public string archetypeName = "Ped_Commuter";
        public float maxAudibleDistance = 28f;
        public float characterCooldown = 4.2f;
        public float pitchJitter = 0.06f;

        [System.Serializable]
        public struct BarkSet
        {
            public VoiceBarkCategory category;
            public AudioClip[] clips;
        }

        public BarkSet[] barkSets;

        private AudioSource _source;
        private float _lastLocalPlay = -99f;
        private static float _lastGlobalBark = -99f;
        private const float GlobalCrowdGap = 1.65f;

        private readonly Dictionary<VoiceBarkCategory, AudioClip[]> _lookup =
            new Dictionary<VoiceBarkCategory, AudioClip[]>();

        private void Awake()
        {
            _source = GetComponent<AudioSource>();
            _source.spatialBlend = 1.0f;
            _source.rolloffMode = AudioRolloffMode.Logarithmic;
            _source.minDistance = 2.5f;
            _source.maxDistance = maxAudibleDistance;
            _source.playOnAwake = false;

            if (barkSets != null)
            {
                foreach (var set in barkSets)
                {
                    if (set.clips != null && set.clips.Length > 0)
                        _lookup[set.category] = set.clips;
                }
            }
        }

        public bool PlayBark(VoiceBarkCategory category, bool bypassGlobalCooldown = false)
        {
            if (!_lookup.TryGetValue(category, out var clips) || clips.Length == 0)
                return false;

            var cam = Camera.main;
            if (cam != null && Vector3.Distance(transform.position, cam.transform.position) > maxAudibleDistance)
                return false;

            if (Time.time - _lastLocalPlay < characterCooldown && !bypassGlobalCooldown)
                return false;

            if (!bypassGlobalCooldown && Time.time - _lastGlobalBark < GlobalCrowdGap)
                return false;

            var clip = clips[Random.Range(0, clips.Length)];
            _source.pitch = 1.0f + Random.Range(-pitchJitter, pitchJitter);
            _source.PlayOneShot(clip);

            _lastLocalPlay = Time.time;
            _lastGlobalBark = Time.time;
            return true;
        }

        /// <summary>Hook for Phase 5 Y / N street conversations.</summary>
        public void PlayDialogueReply(bool positive)
        {
            PlayBark(positive ? VoiceBarkCategory.ReplyPositive : VoiceBarkCategory.ReplyNegative, true);
        }

        public bool IsSpeaking => _source != null && _source.isPlaying;
    }
}
