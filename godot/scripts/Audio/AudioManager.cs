using System;
using System.Collections.Generic;
using Backrooms.Game;
using Backrooms.Player;
using Backrooms.World;
using Godot;

namespace Backrooms.Audio;

/// <summary>
/// Sound cues, greeter voice bank, ambience hum, footsteps, heartbeat and sound captions.
/// Port of src/app/audio/audio.ts, audio-bank.ts and src/level0/game/ambience.ts.
/// </summary>
public sealed partial class AudioManager : Node
{
    private readonly record struct CueSpan(float Offset, float Duration);

    private readonly record struct ActiveCue(AudioStreamPlayer Player, CueSpan Span, float Volume, bool Loop);

    private Dictionary<string, CueSpan> _sounds = new();
    private Dictionary<string, CueSpan> _greeter = new();
    private readonly List<ActiveCue> _active = new();
    private AudioStream _soundsStream;
    private AudioStream _greeterStream;
    private AudioStreamWav _thump;
    private AudioStreamPlayer _standeeVoice;
    private AudioStream _titleStream;
    private AudioStreamPlayer _titlePlayer;

    public bool CaptionsEnabled { get; set; } = true;
    private bool Muted => _volumeScale <= 0.001f;
    public event Action<string, float> OnCaption;

    private Vector3 _lastPos;
    private bool _hasLastPos;
    private float _stride = 0.72f;
    private int _stepVariant;
    private bool _wasGrounded = true;
    private float _stress;
    private float _beatTimer;
    private float _beingStepTimer;
    private float _beingCaptionTimer;
    private float _volumeScale = 1f;
    public bool StandeeEnabled { get; set; } = true;

    private sealed class Greeting
    {
        public string Code, Text, En, Ru;
    }

    private static readonly Greeting[] Greetings =
    {
        new() { Code = "en-US", Text = "Hello. Welcome.", En = "Hello. Welcome.", Ru = "Здравствуйте. Добро пожаловать." },
        new() { Code = "es-ES", Text = "Hola. Bienvenido.", En = "Hello. Welcome.", Ru = "Привет. Добро пожаловать." },
        new() { Code = "fr-FR", Text = "Bonjour. Bienvenue.", En = "Hello. Welcome.", Ru = "Здравствуйте. Добро пожаловать." },
        new() { Code = "de-DE", Text = "Hallo. Willkommen.", En = "Hello. Welcome.", Ru = "Привет. Добро пожаловать." },
        new() { Code = "ru-RU", Text = "Здравствуйте. Добро пожаловать.", En = "Hello. Welcome.", Ru = "Здравствуйте. Добро пожаловать." },
        new() { Code = "pt-BR", Text = "Olá. Bem-vindo.", En = "Hello. Welcome.", Ru = "Привет. Добро пожаловать." },
        new() { Code = "it-IT", Text = "Ciao. Benvenuto.", En = "Hello. Welcome.", Ru = "Привет. Добро пожаловать." },
        new() { Code = "pl-PL", Text = "Cześć. Witamy.", En = "Hello. Welcome.", Ru = "Привет. Добро пожаловать." },
        new() { Code = "tr-TR", Text = "Merhaba. Hoş geldiniz.", En = "Hello. Welcome.", Ru = "Привет. Добро пожаловать." },
        new() { Code = "ja-JP", Text = "こんにちは。ようこそ。", En = "Hello. Welcome.", Ru = "Здравствуйте. Добро пожаловать." },
        new() { Code = "zh-CN", Text = "你好。欢迎。", En = "Hello. Welcome.", Ru = "Здравствуйте. Добро пожаловать." },
        new() { Code = "ko-KR", Text = "안녕하세요. 환영합니다.", En = "Hello. Welcome.", Ru = "Здравствуйте. Добро пожаловать." },
        new() { Code = "hi-IN", Text = "नमस्ते। स्वागत है।", En = "Hello. Welcome.", Ru = "Здравствуйте. Добро пожаловать." },
        new() { Code = "ar-SA", Text = "مرحبا. أهلا وسهلا.", En = "Hello. Welcome.", Ru = "Здравствуйте. Добро пожаловать." },
    };

    private readonly Queue<Greeting> _greeterQueue = new();
    private bool _greeterActive;
    private int _greeterCursor;
    private float _greeterTime;
    private float _greeterNextSpeakAt;
    private float _greeterNextSequenceAt;

    public float Volume
    {
        get => _volumeScale;
        set
        {
            _volumeScale = Mathf.Clamp(value, 0f, 1f);
            foreach (var cue in _active) cue.Player.VolumeDb = CurrentVolume(cue.Volume);
            if (_titlePlayer != null) _titlePlayer.VolumeDb = CurrentVolume(0.4f);
        }
    }

    public override void _Ready()
    {
        _sounds = LoadCues("res://assets/audio/sounds.json");
        _greeter = LoadCues("res://assets/audio/greeter.json");
        // Silent runs still use cue durations for captions.
        if (AudioServer.GetDriverName() == "Dummy") return;

        _soundsStream = GD.Load<AudioStream>("res://assets/audio/sounds.mp3");
        _greeterStream = GD.Load<AudioStream>("res://assets/audio/greeter.mp3");
        _thump = BuildThump();

        if (_sounds.TryGetValue("interior", out var hum)) PlaySpan(_soundsStream, hum, 0.28f, 0.9f, loop: true);
        if (_sounds.TryGetValue("motor", out var buzz)) PlaySpan(_soundsStream, buzz, 0.045f, 1.82f, loop: true);
    }

    public void StopAll()
    {
        foreach (var cue in _active)
        {
            cue.Player.Stop();
            cue.Player.Stream = null;
            cue.Player.QueueFree();
        }
        _active.Clear();
        _standeeVoice = null;
        _titlePlayer?.Stop();
        _greeterQueue.Clear();
    }

    public override void _ExitTree()
    {
        StopAll();
        _soundsStream = null;
        _greeterStream = null;
        _thump = null;
        _titleStream = null;
        _titlePlayer = null;
    }

    private static Dictionary<string, CueSpan> LoadCues(string path)
    {
        var result = new Dictionary<string, CueSpan>();
        if (!FileAccess.FileExists(path)) return result;
        var parsed = Json.ParseString(FileAccess.GetFileAsString(path));
        if (parsed.VariantType != Variant.Type.Dictionary) return result;
        var dict = parsed.AsGodotDictionary();
        foreach (var key in dict.Keys)
        {
            var arr = dict[key].AsGodotArray();
            if (arr.Count < 2) continue;
            result[key.AsString()] = new CueSpan((float)arr[0].AsDouble(), (float)arr[1].AsDouble());
        }
        return result;
    }

    private static float BeatSample(float time, float start, float gain, float freq, float body, float clickGain)
    {
        float t = time - start;
        if (t < 0f || t > body + 0.07f) return 0f;
        float sample = 0f;
        if (t <= body)
        {
            float endFreq = Mathf.Max(48f, freq * 0.55f);
            float ratio = endFreq / freq;
            float k = Mathf.Log(ratio);
            float phase = Mathf.Abs(k) < 0.0001f
                ? freq * t
                : freq * (Mathf.Pow(ratio, t / body) - 1f) / k * body;
            float env = Mathf.Min(1f, t / 0.01f) * Mathf.Exp(-6.2f * t / body);
            sample += Mathf.Sin(2f * Mathf.Pi * phase) * env * gain;
        }
        if (t <= 0.06f)
        {
            float cfreq = Mathf.Lerp(freq * 2.4f, freq * 1.1f, Mathf.Clamp(t / 0.05f, 0f, 1f));
            float cphase = cfreq * t;
            float frac = cphase - Mathf.Floor(cphase);
            float tri = 4f * Mathf.Abs(frac - 0.5f) - 1f;
            float cenv = Mathf.Min(1f, t / 0.006f) * Mathf.Exp(-5.5f * t / 0.055f);
            sample += tri * cenv * gain * clickGain;
        }
        return sample;
    }

    private static AudioStreamWav BuildThump()
    {
        const int rate = 22050;
        const float seconds = 0.46f;
        int samples = (int)(rate * seconds);
        var data = new byte[samples * 2];
        for (int i = 0; i < samples; i++)
        {
            float t = i / (float)rate;
            float sample = BeatSample(t, 0f, 1f, 78f, 0.2f, 0.45f)
                + BeatSample(t, 0.16f, 0.62f, 58f, 0.24f, 0.45f);
            short value = (short)(Mathf.Clamp(sample * 0.9f, -1f, 1f) * 32000f);
            data[i * 2] = (byte)(value & 0xFF);
            data[i * 2 + 1] = (byte)((value >> 8) & 0xFF);
        }
        return new AudioStreamWav
        {
            Format = AudioStreamWav.FormatEnum.Format16Bits,
            MixRate = rate,
            Stereo = false,
            Data = data,
        };
    }

    /// <summary>Looping title theme while the main menu is open. Stops when the run starts.</summary>
    public void SetMenuMusic(bool enabled)
    {
        if (_titleStream == null)
        {
            const string path = "res://assets/audio/title.mp3";
            if (!ResourceLoader.Exists(path)) return;
            _titleStream = GD.Load<AudioStream>(path);
            if (_titleStream is AudioStreamMP3 mp3) mp3.Loop = true;
        }
        if (_titleStream == null) return;
        if (enabled)
        {
            if (_titlePlayer == null)
            {
                _titlePlayer = new AudioStreamPlayer
                {
                    Stream = _titleStream,
                    VolumeDb = CurrentVolume(0.4f),
                };
                AddChild(_titlePlayer);
            }
            _titlePlayer.VolumeDb = CurrentVolume(0.4f);
            if (!_titlePlayer.Playing) _titlePlayer.Play();
        }
        else
        {
            _titlePlayer?.Stop();
        }
    }

    private float CurrentVolume(float linear) => Muted ? -80f : Mathf.LinearToDb(Mathf.Max(0.0001f, linear * _volumeScale));

    private AudioStreamPlayer PlaySpan(AudioStream stream, CueSpan span, float volume, float pitch = 1f, bool loop = false)
    {
        if (stream == null || span.Duration <= 0f || (Muted && !loop)) return null;
        var player = new AudioStreamPlayer
        {
            Stream = stream,
            VolumeDb = CurrentVolume(volume),
            PitchScale = pitch,
        };
        AddChild(player);
        player.Play(span.Offset);
        _active.Add(new ActiveCue(player, span, volume, loop));
        return player;
    }

    public void PlayCue(string name, float volume = 1f, float pitch = 1f)
    {
        if (_sounds.TryGetValue(name, out var span)) PlaySpan(_soundsStream, span, volume, pitch);
    }

    public void PlayGreeter(string caption = null)
    {
        string language = OS.GetLocaleLanguage();
        var greeting = Array.Find(Greetings, item => item.Code.StartsWith(language + "-", StringComparison.OrdinalIgnoreCase))
            ?? Greetings[0];
        if (!_greeter.TryGetValue(greeting.Code, out var span)) return;
        PlaySpan(_greeterStream, span, 0.9f);
        Caption(caption ?? GreetingCaption(greeting), Mathf.Min(span.Duration, 3.2f));
    }

    public void PlayRecording()
    {
        if (!_greeter.TryGetValue("en-US", out var span)) return;
        PlaySpan(_greeterStream, span, 0.85f, 0.84f);
        Caption(Loc.T("Recording: \"Hello. Welcome. Do not answer it.\"",
            "Запись: «Здравствуйте. Добро пожаловать. Не отвечайте ей.»"), Mathf.Min(span.Duration, 3.2f));
    }

    private static string GreetingCaption(Greeting greeting)
    {
        string translation = Loc.Ru ? greeting.Ru : greeting.En;
        if (translation == greeting.Text) return greeting.Text;
        return Loc.T("Original: ", "Оригинал: ") + greeting.Text + "\n"
            + Loc.T("Translation: ", "Перевод: ") + translation;
    }

    public void Caption(string text, float duration)
    {
        if (CaptionsEnabled) OnCaption?.Invoke(text, duration);
    }

    // Audio continues in menus and after endings, even when gameplay updates stop.
    public override void _Process(double delta)
    {
        for (int i = _active.Count - 1; i >= 0; i--)
        {
            var cue = _active[i];
            var player = cue.Player;
            if (player.Playing && player.GetPlaybackPosition() < cue.Span.Offset + cue.Span.Duration) continue;
            player.Stop();
            if (cue.Loop)
            {
                player.Play(cue.Span.Offset);
                continue;
            }
            if (player == _standeeVoice) _standeeVoice = null;
            player.QueueFree();
            _active.RemoveAt(i);
        }
    }

    public void Update(double delta, PlayerController player, Being being,
        bool sealedPassage = false, float noclipDistance = 99f, float wingDistance = 99f)
    {
        float dt = (float)delta;
        UpdateFootsteps(player);
        UpdateHeartbeat(dt, player, being, sealedPassage, noclipDistance, wingDistance);
        UpdateStandeeGreeter(dt, player);
    }

    private void UpdateStandeeGreeter(float dt, PlayerController player)
    {
        _greeterTime += dt;
        var feet = player.GlobalPosition;
        float distance = new Vector2(feet.X - 2 * Level0.Cell, feet.Z + Level0.Cell).Length();
        if (!StandeeEnabled || distance > 11f)
        {
            _standeeVoice?.Stop();
            _greeterActive = false;
            _greeterQueue.Clear();
            return;
        }
        if (!_greeterActive && distance < 7.2f)
        {
            _greeterActive = true;
            StartGreeterSequence();
        }
        if (_greeterActive && _greeterQueue.Count == 0 && _greeterTime >= _greeterNextSequenceAt)
        {
            StartGreeterSequence();
        }
        if (_greeterQueue.Count > 0 && _greeterTime >= _greeterNextSpeakAt)
        {
            var greeting = _greeterQueue.Dequeue();
            _greeter.TryGetValue(greeting.Code, out var span);
            _standeeVoice = PlaySpan(_greeterStream, span, 0.85f);
            float captionDuration = Mathf.Max(2.05f, span.Duration);
            Caption(GreetingCaption(greeting), captionDuration);
            _greeterNextSpeakAt = _greeterTime + Mathf.Max(2.35f, span.Duration + 0.35f);
            if (_greeterQueue.Count == 0) _greeterNextSequenceAt = _greeterTime + captionDuration + 6f;
        }
    }

    private void StartGreeterSequence()
    {
        int total = Greetings.Length;
        for (int i = 0; i < 4; i++) _greeterQueue.Enqueue(Greetings[(_greeterCursor + i) % total]);
        _greeterCursor = (_greeterCursor + 4) % total;
        _greeterNextSpeakAt = _greeterTime + 0.75f;
        PlayCue("tune", 0.13f, 0.48f);
    }

    private void UpdateFootsteps(PlayerController player)
    {
        var pos = player.GlobalPosition;
        if (!_hasLastPos)
        {
            _lastPos = pos;
            _hasLastPos = true;
            return;
        }
        var deltaPos = pos - _lastPos;
        _lastPos = pos;
        float moved = new Vector2(deltaPos.X, deltaPos.Z).Length();

        bool grounded = player.IsGrounded;
        if (!_wasGrounded && grounded)
        {
            PlayCue("land", 0.18f, 0.94f);
        }
        else if (_wasGrounded && !grounded && player.VerticalVelocity > 0.5f)
        {
            PlayCue("leap", 0.26f, 0.96f);
        }
        _wasGrounded = grounded;

        if (grounded && moved > 0.001f)
        {
            bool sprint = player.Sprinting;
            _stride += moved / (sprint ? 2.02f : 1.68f);
            if (_stride >= 1f)
            {
                _stride %= 1f;
                _stepVariant = (_stepVariant + 1) % 4;
                float volume = player.Crouched ? 0.05f : sprint ? 0.22f : 0.15f;
                float rate = sprint ? 1.02f : 0.94f;
                PlayCue($"soft{_stepVariant}", volume, rate);
            }
        }
        else if (!grounded)
        {
            _stride = 0.72f;
        }
    }

    private void UpdateHeartbeat(float dt, PlayerController player, Being being,
        bool sealedPassage, float noclipDistance, float wingDistance)
    {
        float target = 0f;
        if (being != null && !being.Caught)
        {
            var feet = player.GlobalPosition;
            float dist = being.Position.DistanceTo(feet);
            if (sealedPassage) target += 0.4f;
            if (noclipDistance < 6.5f) target += 0.45f * (1f - noclipDistance / 6.5f);
            if (wingDistance < 16f) target += 0.18f * (1f - wingDistance / 16f);
            if (being.CurrentState == Being.State.Chase) target += 0.72f * (1f - Mathf.Min(1f, dist / 12f)) + 0.12f;
            else if (being.CurrentState == Being.State.Investigate || being.CurrentState == Being.State.Search)
                target += 0.3f * (1f - Mathf.Min(1f, dist / 16f));
            else if (dist < 12f) target += 0.42f * (1f - dist / 12f);
            if (player.Sprinting) target += 0.1f;
            target = Mathf.Clamp(target, 0f, 1f);

            if (being.CurrentState == Being.State.Chase && dist < 12f)
            {
                _beingStepTimer -= dt;
                if (_beingStepTimer <= 0f)
                {
                    _beingStepTimer = 0.48f;
                    PlayCue($"stone{_stepVariant++ & 3}", Mathf.Clamp(0.28f - dist * 0.015f, 0.08f, 0.28f), 1.05f);
                }
                _beingCaptionTimer -= dt;
                if (_beingCaptionTimer <= 0f)
                {
                    _beingCaptionTimer = 5f;
                    Caption(Loc.T("Heavy footsteps behind you.", "Тяжёлые шаги позади."), 2f);
                }
            }
        }

        _stress += (target - _stress) * Mathf.Min(1f, dt * 7f);
        if (_stress < 0.08f) return;
        _beatTimer -= dt;
        if (_beatTimer > 0f) return;
        float bpm = 62f + _stress * 58f;
        _beatTimer = 60f / bpm;
        if (_thump != null) PlaySpan(_thump, new CueSpan(0, 0.46f), 0.14f + _stress * 0.28f);
    }
}
