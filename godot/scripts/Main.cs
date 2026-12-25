using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Nodes;
using Backrooms.Audio;
using Backrooms.Game;
using Backrooms.Player;
using Backrooms.Render;
using Backrooms.UI;
using Backrooms.World;
using Godot;

namespace Backrooms;

public partial class Main : Node3D
{
    private PlayerController _player;
    private InteractionSystem _interact;
    private CampaignController _campaign;
    private Being _being;
    private Presences _presences;
    private GameHud _hud;
    private GameMenus _menus;
    private AudioManager _audio;
    private GeneratedWorld _generated;
    private CloudSync _cloud;
    private PostFx _postFx;
    private bool _caught;
    private bool _paused;
    private bool _menuOpen;
    private bool _survival;
    private float _survivalTime;
    private int _survivalChases;
    private readonly HashSet<(int, int)> _survivalRooms = new();
    private PrologueWorld _prologueWorld;
    private bool _prologueFalling;
    private float _prologueFallTime;
    private Godot.Environment _env;
    private EncounterSystem _encounters;
    private float _noclipCooldown;
    private BeingNav _nav;
    private float _farHuntTimer = 24f;
    private float _levelTime;
    private float _campaignProgressCheckAt;
    private string _progressSignature = "";
    private float _calmTimer;
    private float _chaseRestUntil;
    private bool _wasChasing;
    private readonly SurvivalHound _survivalHound = new();
    private float _ductTime;
    private float _ductAbsent;
    private float _ductSummonAt;
    private bool _ductWarned;
    private TouchControls _touch;
    private int _survivalAlmonds;
    private int _survivalDecayStage;
    private int _survivalEscapes;
    private int _survivalAnomalies;
    private float _breathCharge = 1f;
    private float _breathRecover;
    private bool _holdingBreath;
    private bool _survivalStartTipArmed;
    private float _breathTipAt = -1f;
    private bool _ductTipQueued;
    private readonly List<(Node3D Node, float Until)> _decoys = new();
    private Node3D _sightingNode;
    private float _sightingUntil;
    private float _nextSightingAt;
    private CpuParticles3D _dust;

    public override void _Ready()
    {
        SaveData.Load();
        CampaignStore.Load();
        TelegramBridge.Ready();
        switch (OS.GetEnvironment("BACKROOMS_LEVEL"))
        {
            case "prologue":
                BuildPrologueLevel();
                break;
            default:
                BuildLevel0();
                break;
        }

        ApplySettings();
        _menuOpen = _survival && (OS.GetEnvironment("BACKROOMS_MENU") == "1"
            || (OS.GetEnvironment("BACKROOMS_VIEW").Length == 0
                && OS.GetEnvironment("BACKROOMS_SHOT").Length == 0
                && OS.GetEnvironment("BACKROOMS_SKIP_MENU") != "1"));
        _menus.ShowMain(_menuOpen);
        UpdateInputState();
        if (OS.GetEnvironment("BACKROOMS_SHOT") is { Length: > 0 } shotPath)
            CaptureScreenshot(shotPath);
    }

    private void BuildLevel0()
    {
        // Like src/start.ts, keep campaign scenes behind an explicit developer override.
        _survival = OS.GetEnvironment("BACKROOMS_SURVIVAL") != "0";
        BuildEnvironment();
        var core = CorePlan.Create(42);
        new LevelBuilder().Build(this, core);
        Props.Build(this, core);
        SetPieces.Build(this);
        GraffitiLayer.Build(this);
        var furniture = new FurnitureLayer(this);
        furniture.FurnishCell(1, -1, 42);
        furniture.FurnishCell(2, -1, 42);
        CoreLamps.Build(this, out var lamps);
        _generated = new GeneratedWorld(this, furniture);

        _interact = new InteractionSystem(lamps) { Survival = _survival };
        _interact.BuildDevices(this);
        _interact.OnChanged += () => SaveCampaignProgress();

        BuildPlayerAndUi(new Vector3(Level0.Spawn.X, Level0.Spawn.Y, Level0.Spawn.Z), Level0.Spawn.Yaw);
        BuildDust();
        _hud.Bind(_interact);
        _menus.OnPlay += () =>
        {
            _menuOpen = false;
            _menus.ShowMain(false);
            UpdateInputState();
        };
        _interact.OnCue += HandleCue;
        _cloud = new CloudSync();
        AddChild(_cloud);
        _cloud.OnStateChanged += () => _menus?.RefreshTexts();
        _cloud.Sync();

        _campaign = new CampaignController(_interact, _player, _survival);
        if (!_survival) _campaign.BuildShiftGate(this);
        _campaign.OnMessage += _hud.ShowToast;
        _campaign.OnEnding += (title, body) =>
        {
            UpdateInputState();
            SaveData.RecordLevel("level0", _levelTime);
            var result = BuildCampaignResult("escaped");
            CampaignStore.RememberResult(result);
            _cloud?.QueueRun(result);
            SaveCampaignProgress();
            _hud.ShowEnding(title, body);
        };
        _campaign.OnCue += HandleCue;

        _nav = new BeingNav(core);
        _being = new Being(_nav, this, new Vector3(5 * Level0.Cell, 0, Level0.Cell));
        _being.OnCaught += HandleCaught;
        _being.OnChaseStart += () => { _survivalChases++; };
        _presences = new Presences(_nav);
        _presences.Build(this);
        _encounters = new EncounterSystem();
        _encounters.OnMessage += _hud.ShowToast;
        _encounters.OnInvestigate += pos => _being.Investigate(pos);
        _encounters.OnBlackout += dim => _generated.SetBlackout(dim);
        _encounters.OnChangeCell += (x, z) =>
        {
            _generated.AlterCell(x, z);
            _interact.RemoveGeneratedInCell(x, z);
        };
        _encounters.OnCrt += (pos, yaw) => _interact.AddEncounterCrt(pos, yaw);
        _interact.OnDeviceOn += HandleDeviceOn;
        _interact.OnSteady += Steady;
        _interact.OnLoreOutcome += HandleLoreOutcome;
        _interact.OnAlmondWater += HandleAlmondWater;
        _encounters.OnSteady += Steady;
        _encounters.OnAnomaly += () => { _survivalAnomalies++; };
        _presences.OnLunge += HandlePresenceLunge;
        RestoreCampaignProgress();
    }

    private void BuildDust()
    {
        var mesh = new QuadMesh { Size = new Vector2(0.022f, 0.022f) };
        var material = new StandardMaterial3D
        {
            AlbedoColor = new Color(1f, 0.89f, 0.66f, 0.34f),
            Transparency = BaseMaterial3D.TransparencyEnum.Alpha,
            ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded,
            BillboardMode = BaseMaterial3D.BillboardModeEnum.Enabled,
        };
        mesh.Material = material;
        _dust = new CpuParticles3D
        {
            Amount = SaveData.Quality == 0 ? 70 : 140,
            Lifetime = 10f,
            Preprocess = 5f,
            EmissionShape = CpuParticles3D.EmissionShapeEnum.Sphere,
            EmissionSphereRadius = 5.5f,
            Direction = Vector3.Up,
            Spread = 180f,
            Gravity = Vector3.Zero,
            InitialVelocityMin = 0.02f,
            InitialVelocityMax = 0.08f,
            ScaleAmountMin = 0.7f,
            ScaleAmountMax = 1.4f,
            Mesh = mesh,
            MaterialOverride = material,
            LocalCoords = false,
            Emitting = true,
        };
        AddChild(_dust);
    }

    private bool HandleAlmondWater()
    {
        if (!_survival) return true;
        if (_survivalAlmonds >= SurvivalRules.AlmondCap) return false;
        _survivalAlmonds = SurvivalRules.AddAlmond(_survivalAlmonds);
        _touch?.SetDropAvailable(true);
        if (SaveData.SurvivalTipSeen("water")) return true;
        SaveData.MarkSurvivalTip("water");
        _hud.ShowToast(Loc.T(
            "Almond water steadies you. Bottle stored: drop it as a decoy to pull the Being away.",
            "Миндальная вода успокаивает. Бутылка сохранена: бросьте её как приманку, чтобы увести Существо."));
        return true;
    }

    private void DropDecoy()
    {
        if (!_survival || _caught || _survivalAlmonds <= 0) return;
        var look = _player.LookDirection;
        look.Y = 0f;
        if (look.LengthSquared() < 0.0001f) return;
        look = look.Normalized();
        var pos = _player.GlobalPosition + look * 0.85f;
        pos.Y = 0f;
        if (!DropPointFree(pos))
        {
            pos = _player.GlobalPosition;
            pos.Y = 0f;
        }
        int decoyIx = Mathf.RoundToInt(pos.X / Level0.Cell);
        int decoyIz = Mathf.RoundToInt(pos.Z / Level0.Cell);
        if (GeneratedWorld.LowDuct(decoyIx, decoyIz) || !_being.CanReach(pos))
        {
            _hud.ShowToast(Loc.T("The bottle would land out of its reach.",
                "Бутылка упадёт туда, куда оно не дотянется."));
            return;
        }
        _survivalAlmonds = SurvivalRules.SpendAlmond(_survivalAlmonds);
        _touch?.SetDropAvailable(_survivalAlmonds > 0);
        var node = new Node3D { Position = pos };
        Props.PlaceModel(node, "almond", Vector3.Zero,
            new Vector3(0, (float)GD.RandRange(0, Mathf.Tau), 0), folder: "models");
        AddChild(node);
        _decoys.Add((node, _survivalTime + SurvivalRules.DecoySeconds));
        _being.Lure(pos);
        _audio.PlayCue("click", 0.22f, 0.68f);
        _hud.ShowToast(Loc.T(
            "The bottle rolls across the carpet. Something turns toward the sound.",
            "Бутылка катится по ковру. Что-то поворачивает на звук."));
    }

    private void ApplySurvivalDecay()
    {
        if (_env == null || !_survival) return;
        float dim = SurvivalRules.DecayDim(_survivalDecayStage);
        _env.FogDensity = 0.038f + SurvivalRules.DecayFog(_survivalDecayStage);
        _env.TonemapExposure = 1.03f - dim * 0.55f;
        _env.AmbientLightEnergy = 0.2f * (1f - dim);
    }

    private void TrySpawnSighting()
    {
        if (_sightingNode != null && GodotObject.IsInstanceValid(_sightingNode)) return;
        var look = _player.LookDirection;
        look.Y = 0f;
        if (look.LengthSquared() < 0.0001f) return;
        look = look.Normalized();
        for (int attempt = 0; attempt < 24; attempt++)
        {
            float yaw = (float)GD.RandRange(-0.9, 0.9);
            var dir = look.Rotated(Vector3.Up, yaw);
            float dist = (float)GD.RandRange(7.0, 13.0);
            var point = _player.GlobalPosition + dir * dist;
            point.Y = 0f;
            int ix = Mathf.RoundToInt(point.X / Level0.Cell);
            int iz = Mathf.RoundToInt(point.Z / Level0.Cell);
            if (GeneratedWorld.IsAuthored(ix, iz) || GeneratedWorld.LowDuct(ix, iz)) continue;
            if (point.DistanceTo(_being.Position) < 8f) continue;
            var target = new Vector3(point.X, 1.6f, point.Z);
            using var query = PhysicsRayQueryParameters3D.Create(_player.EyePosition, target);
            query.Exclude = new Godot.Collections.Array<Rid> { _player.GetRid() };
            using var hit = GetWorld3D().DirectSpaceState.IntersectRay(query);
            if (hit.Count > 0) continue;
            var root = new Node3D
            {
                Position = point,
                Rotation = new Vector3(0, Mathf.Atan2(_player.GlobalPosition.X - point.X, _player.GlobalPosition.Z - point.Z), 0),
            };
            var mat = new StandardMaterial3D { AlbedoColor = new Color("#0d0c09"), Roughness = 1f };
            root.AddChild(new MeshInstance3D
            {
                Mesh = new CapsuleMesh { Radius = 0.16f, Height = 1.8f, RadialSegments = 8, Rings = 4 },
                MaterialOverride = mat,
                Position = new Vector3(0, 0.85f, 0),
            });
            root.AddChild(new MeshInstance3D
            {
                Mesh = new SphereMesh { Radius = 0.13f, Height = 0.3f, RadialSegments = 8, Rings = 6 },
                MaterialOverride = mat,
                Position = new Vector3(0, 1.85f, 0),
            });
            AddChild(root);
            _sightingNode = root;
            _sightingUntil = _survivalTime + 1.4f;
            _audio.Caption(Loc.T("A silhouette watches from the dark", "Силуэт наблюдает из темноты"), 1.4f);
            return;
        }
    }

    private bool Resting => _survival && _survivalTime < _chaseRestUntil;

    private void Steady(float seconds)
    {
        _calmTimer = Mathf.Max(_calmTimer, seconds);
    }

    private void HandleDeviceOn(string kind, Vector3 position)
    {
        if (!_survival) return;
        bool wasChasing = _being.CurrentState == Being.State.Chase;
        if (_being.Lure(position) && wasChasing)
            _hud.ShowToast(Loc.T("The device pulls it away. Run.", "Устройство отвлекло его. Бегите."));
    }

    private void HandleLoreOutcome(string outcome, Vector3 position)
    {
        switch (outcome)
        {
            case "recording":
                _audio.PlayRecording();
                _audio.PlayCue("tune", 0.13f, 0.52f);
                var point = new Vector3(position.X, 0f, position.Z);
                if (_survival) _being.Lure(point);
                else _being.Investigate(point);
                _hud.ShowToast(_survival
                    ? Loc.T("The recording calls it toward the recorder. Stay out of sight.",
                        "Запись тянет его к диктофону. Не попадайтесь на глаза.")
                    : Loc.T("The recorder plays a muffled welcome. Something turns toward the sound.",
                        "Диктофон проигрывает приглушённое приветствие. Что-то поворачивает на звук."));
                break;
            case "anomaly":
                _survivalAnomalies++;
                _being.Investigate(_player.GlobalPosition);
                _audio.PlayCue("deny", 0.22f, 1.15f);
                _hud.ShowToast(Loc.T("The paper clicks in your hand. Something heard where you are.",
                    "Бумага щёлкает в руке. Что-то услышало, где вы находитесь."));
                break;
            case "calm":
                Steady(20f);
                _audio.PlayCue("soft2", 0.35f, 0.86f);
                _hud.ShowToast(Loc.T("The directive steadies your breath. Your steps stay quiet for a while.",
                    "Директива выравнивает дыхание. Некоторое время ваши шаги тише."));
                break;
        }
    }

    private void HandlePresenceLunge(Vector3 position)
    {
        if (!_survival || Resting) return;
        _being.Investigate(position);
    }

    private void BuildPrologueLevel()
    {
        BuildEnvironment(prologue: true);
        _prologueWorld = new PrologueWorld(this);
        BuildPlayerAndUi(_prologueWorld.Spawn, 0f);
        _hud.HideSignals();
        RefreshObjective();
        _hud.ShowToast(PrologueGoal());
    }

    private static string PrologueGoal() =>
        Loc.T("The store closed an hour ago. Walk to the service door at the far end.",
            "Магазин закрылся час назад. Идите к служебной двери в дальнем конце.");

    private void BuildPlayerAndUi(Vector3 spawn, float yaw)
    {
        float pitch = -0.05f;
        if (OS.GetEnvironment("BACKROOMS_VIEW") is { Length: > 0 } view)
        {
            var parts = view.Split(',');
            if (parts.Length >= 3)
            {
                spawn = new Vector3(parts[0].ToFloat(), parts[1].ToFloat(), parts[2].ToFloat());
                if (parts.Length >= 4) yaw = parts[3].ToFloat();
                if (parts.Length >= 5) pitch = parts[4].ToFloat();
            }
        }
        _player = new PlayerController { Name = "Player", Position = spawn };
        _player.Configure(yaw, pitch);
        AddChild(_player);

        _postFx = new PostFx();
        AddChild(_postFx);
        _hud = new GameHud();
        AddChild(_hud);
        if (TouchControls.IsSupported)
        {
            _hud.SetTouch(true);
            _touch = new TouchControls { Name = "TouchControls" };
            _hud.AddChild(_touch);
            _touch.PauseRequested += () => SetPaused(true);
            _player.BindTouch(_touch);
        }

        if (_touch != null) _touch.DropRequested += DropDecoy;

        _audio = new AudioManager { CaptionsEnabled = SaveData.Captions, StandeeEnabled = _interact != null };
        AddChild(_audio);
        _audio.OnCaption += _hud.ShowCaption;

        BuildMenus();
    }

    private void BuildMenus()
    {
        _menus = new GameMenus();
        AddChild(_menus);
        _menus.OnResume += () => SetPaused(false);
        _menus.OnRestart += RestartRun;
        _hud.OnRetry += RestartRun;
        _menus.OnBindingsChanged += _hud.RefreshLocalized;
        _menus.OnToggleLanguage += () =>
        {
            SaveData.ToggleLanguage();
            _menus.RefreshTexts();
            _hud.RefreshLocalized();
            RefreshObjective();
        };
        _menus.OnToggleCaptions += () =>
        {
            SaveData.ToggleCaptions();
            _audio.CaptionsEnabled = SaveData.Captions;
            _menus.RefreshTexts();
        };
        _menus.OnQuit += () => Quit();
        _menus.OnCycleQuality += () => { SaveData.CycleQuality(); ApplySettings(); };
        _menus.OnCycleSensitivity += () => { SaveData.CycleSensitivity(); ApplySettings(); };
        _menus.OnCycleFieldOfView += () => { SaveData.CycleFieldOfView(); ApplySettings(); };
        _menus.OnToggleReducedFlashes += () => { SaveData.ToggleReducedFlashes(); ApplySettings(); };
        _menus.OnCycleVolume += () => { SaveData.CycleVolume(); ApplySettings(); };
        _menus.OnRequestRecords += () =>
        {
            _cloud?.Sync();
            _cloud?.FetchLeaderboard(ShowLeaderboard);
        };
        _menus.OnRequestSync += () => _cloud?.Sync(true);
    }

    private void ShowLeaderboard(List<CloudSync.LeaderboardRow> rows)
    {
        if (rows == null)
        {
            _menus.SetLeaderboard(Loc.T("Online records unavailable.", "Онлайн-рекорды недоступны."));
            return;
        }
        if (rows.Count == 0)
        {
            _menus.SetLeaderboard(Loc.T("No online records yet.", "Онлайн-рекордов пока нет."));
            return;
        }
        var lines = new List<string> { Loc.T("Online top 10:", "Онлайн топ-10:") };
        for (int i = 0; i < rows.Count; i++)
            lines.Add($"{i + 1}. {rows[i].Name}  {FormatTime(rows[i].Elapsed)}  seed {rows[i].Seed}");
        _menus.SetLeaderboard(string.Join("\n", lines));
    }

    private void UpdateFarHunt(double delta, bool resting)
    {
        if (resting || _being.Caught || _being.CurrentState == Being.State.Chase) return;
        int ix = Mathf.RoundToInt(_player.GlobalPosition.X / Level0.Cell);
        int iz = Mathf.RoundToInt(_player.GlobalPosition.Z / Level0.Cell);
        int tier = GeneratedWorld.DepthStage(ix, iz);
        if (tier < 1) return;
        _farHuntTimer -= (float)delta;
        if (_farHuntTimer > 0f) return;
        _farHuntTimer = tier >= 2 ? 14f : 22f;
        (int dx, int dz)[] offsets = { (3, 1), (-3, 2), (2, -4), (-4, -1), (4, -2), (1, 4), (-2, 3), (4, 1) };
        foreach (var (dx, dz) in offsets)
        {
            int tx = ix + dx, tz = iz + dz;
            if (GeneratedWorld.IsAuthored(tx, tz)) continue;
            _being.ResetPosition(new Vector3(tx * Level0.Cell, 0, tz * Level0.Cell));
            _audio.Caption(Loc.T("Something heavy moves closer through the halls.", "Что-то тяжёлое приближается по залам."), 2.6f);
            return;
        }
    }

    private void UpdateWaypoint()
    {
        if (_survival) return;
        string targetId;
        string label;
        var signals = _interact.Signals;
        if (signals.Count >= 2)
        {
            if (!_campaign.Sealed)
            {
                targetId = "exit";
                label = Loc.T("Close the loop", "Замкните петлю");
            }
            else if (!_interact.RadioOn)
            {
                targetId = "radio";
                label = Loc.T("Radio in the starting room", "Радио в стартовой комнате");
            }
            else if (!_interact.CrtOn)
            {
                targetId = "crt";
                label = Loc.T("TV in the starting room", "Телевизор в стартовой комнате");
            }
            else
            {
                targetId = "exit";
                label = Loc.T("Blue tape door", "Дверь из синего скотча");
            }
        }
        else if (!_interact.HasSignal("voice"))
        {
            targetId = "story-voice";
            label = Loc.T("Record the voice", "Записать голос");
        }
        else if (!_interact.HasSignal("screen"))
        {
            targetId = "story-crt";
            label = Loc.T("Clear the interference", "Погасить помехи");
        }
        else
        {
            targetId = "exit";
            label = Loc.T("Blue tape door", "Дверь из синего скотча");
        }

        Vector3 target;
        if (targetId == "exit")
        {
            target = new Vector3(0, 0, -Level0.Cell / 2f + Level0.Wall / 2f + 0.38f);
        }
        else
        {
            var spot = _interact.FindSpot(targetId);
            if (spot == null)
            {
                _hud.SetWaypoint("");
                return;
            }
            target = spot.Position;
        }
        var feet = _player.GlobalPosition;
        float dx = target.X - feet.X, dz = target.Z - feet.Z;
        float straight = Mathf.Sqrt(dx * dx + dz * dz);
        int cellX = Mathf.RoundToInt(feet.X / Level0.Cell);
        int cellZ = Mathf.RoundToInt(feet.Z / Level0.Cell);
        float hideRange = GeneratedWorld.IsAuthored(cellX, cellZ) ? 16f : 8f;
        if (straight < hideRange)
        {
            _hud.SetWaypoint("");
            return;
        }
        var route = _nav.FindPath(feet, target, _campaign.Sealed);
        if (route.Count == 0)
        {
            _hud.SetWaypoint("");
            return;
        }
        float distance = 0f;
        var previous = feet;
        Vector3? aim = null;
        foreach (var point in route)
        {
            distance += previous.DistanceTo(point);
            if (aim == null && previous.DistanceTo(point) > 0.75f) aim = point;
            previous = point;
        }
        if (distance <= 0.01f) distance = straight;
        var aimPoint = aim ?? target;
        float aimX = aimPoint.X - feet.X, aimZ = aimPoint.Z - feet.Z;
        float yaw = _player.Rotation.Y;
        float forward = -aimX * Mathf.Sin(yaw) - aimZ * Mathf.Cos(yaw);
        float right = aimX * Mathf.Cos(yaw) - aimZ * Mathf.Sin(yaw);
        float bearing = Mathf.Atan2(right, forward);
        int arrowIndex = ((Mathf.RoundToInt(bearing / (Mathf.Pi / 4f)) % 8) + 8) % 8;
        string[] arrows = { "↑", "↗", "→", "↘", "↓", "↙", "←", "↖" };
        int metres = Mathf.Max(1, Mathf.RoundToInt(distance));
        _hud.SetWaypoint($"{arrows[arrowIndex]} {metres} m  {label}");
    }

    private void TryNoclip()
    {
        if (_noclipCooldown > 0f || !_player.MovingForward) return;
        var feet = _player.GlobalPosition;
        var look = _player.LookDirection;
        var spot = GeneratedNoclip.Hit(feet.X, feet.Z, look.X, look.Z);
        if (spot == null) return;
        _noclipCooldown = 1.4f;
        _player.Warp(spot.Exit, _player.Rotation.Y);
        _hud.ShowToast(Loc.T("You slip through the wall. The rooms fold behind you.",
            "Вы проскальзываете сквозь стену. Комнаты складываются позади."));
        _audio.PlayCue("fold");
    }

    private static float FlatDistance(Vector3 a, Vector3 b)
    {
        float dx = a.X - b.X, dz = a.Z - b.Z;
        return Mathf.Sqrt(dx * dx + dz * dz);
    }

    private void ProcessPrologue(double delta)
    {
        _prologueWorld.Update(delta, _player.GlobalPosition.Z);
        _audio.Update(delta, _player, null);
        _postFx.Update(delta, 0f);
        if (_prologueFalling)
        {
            _prologueFallTime += (float)delta;
            float k = Mathf.Min(1f, _prologueFallTime / 1.55f);
            float drop = k * k * 5.4f;
            _player.FallPose(drop, -k * 0.42f, k * 0.38f);
            if (drop >= 2.2f)
            {
                OS.SetEnvironment("BACKROOMS_LEVEL", "level0");
                OS.SetEnvironment("BACKROOMS_SURVIVAL", "1");
                RestartRun();
            }
            return;
        }
        if (_player.GlobalPosition.Z < _prologueWorld.FallTriggerZ)
        {
            _prologueFalling = true;
            _prologueFallTime = 0f;
            UpdateInputState();
            _audio.PlayCue("fold");
        }
    }

    private void ApplySettings()
    {
        _player.ApplySettings(SaveData.FieldOfView);
        _audio.Volume = SaveData.Volume;
        _postFx.ReducedFlashes = SaveData.ReducedFlashes;
        _env.SsaoEnabled = SaveData.Quality >= 1;
        _env.GlowEnabled = SaveData.Quality >= 1;
        _env.ReflectedLightSource = SaveData.Quality == 0
            ? Godot.Environment.ReflectionSource.Disabled
            : Godot.Environment.ReflectionSource.Sky;
        GetViewport().Scaling3DScale = SaveData.Quality == 0 ? 0.7f : SaveData.Quality == 1 ? 0.85f : 1f;
        _menus.RefreshTexts();
    }

    private bool Ended => _caught || _campaign?.Ended == true;

    private void UpdateInputState()
    {
        bool playing = !_menuOpen && !_paused && !Ended && !_prologueFalling;
        _player.SetPhysicsProcess(playing);
        _player.SetProcessUnhandledInput(playing);
        _hud.Visible = !_menuOpen && !_paused;
        _touch?.SetGameplayVisible(playing);
        Input.MouseMode = playing && _touch == null ? Input.MouseModeEnum.Captured : Input.MouseModeEnum.Visible;
        if (playing) _player.ResetLookGuard();
        _audio?.SetMenuMusic(_menuOpen && !_paused);
    }

    private void SetPaused(bool paused)
    {
        _paused = paused;
        if (paused) _hud.CloseJournal();
        _menus.ShowPause(paused);
        UpdateInputState();
    }

    private void RestartRun()
    {
        OS.SetEnvironment("BACKROOMS_MENU", "0");
        OS.SetEnvironment("BACKROOMS_SKIP_MENU", "1");
        GetTree().ReloadCurrentScene();
    }

    public override void _UnhandledInput(InputEvent @event)
    {
        if (Ended || _prologueFalling) return;
        if (@event.IsActionPressed("pause"))
        {
            if (_menus.ControlsVisible) _menus.CloseControls();
            else if (_menus.SettingsVisible) _menus.CloseSettings();
            else if (_menus.RecordsVisible) _menus.ShowRecords(false);
            else if (!_menuOpen) SetPaused(!_paused);
            return;
        }

        if (!_menuOpen && !_paused && _interact != null && @event.IsActionPressed("journal"))
            _hud.ToggleJournal();
    }

    public override void _Process(double delta)
    {
        if (_menuOpen || _paused || Ended) return;
        if (_prologueWorld != null) ProcessPrologue(delta);
        else ProcessLevel0(delta);
    }

    private void ProcessLevel0(double delta)
    {
        if (Input.IsActionJustPressed("use"))
        {
            _interact.UseTarget(_player.EyePosition, _player.LookDirection);
            if (_campaign.Ended) return;
        }
        if (_survival && Input.IsActionJustPressed("drop")) DropDecoy();

        _levelTime += (float)delta;
        if (_generated.Update(_player.GlobalPosition.X, _player.GlobalPosition.Z))
        {
            _presences.SyncCells(_generated.LoadedCells, this);
            _interact.SyncGeneratedAlmonds(_generated.LoadedCells);
        }
        _campaign.Update(delta);
        if (_campaign.Ended) return;
        if (!_survival && _levelTime >= _campaignProgressCheckAt)
        {
            _campaignProgressCheckAt = _levelTime + 0.5f;
            SaveCampaignProgress();
        }
        float pressure = _survival ? _survivalTime / 90f : 0f;
        _calmTimer = Mathf.Max(0f, _calmTimer - (float)delta);
        bool resting = Resting;
        _noclipCooldown = Mathf.Max(0f, _noclipCooldown - (float)delta);
        if (_survival)
        {
            if (!_survivalStartTipArmed)
            {
                _survivalStartTipArmed = true;
                _breathTipAt = _levelTime + 4.4f;
            }
            if (_breathTipAt > 0f && _levelTime >= _breathTipAt)
            {
                _breathTipAt = -1f;
                if (!SaveData.SurvivalTipSeen("breath"))
                {
                    SaveData.MarkSurvivalTip("breath");
                    _hud.ShowToast(Loc.T(
                        "Crouch and stay still to hold your breath. It can pass right by you.",
                        "Присядьте и замрите, чтобы задержать дыхание. Оно может пройти мимо."));
                }
            }
            bool canHold = _player.Crouched && _player.HorizontalSpeed < 0.35f && _player.IsGrounded && !resting;
            _holdingBreath = SurvivalRules.StepBreath(ref _breathCharge, ref _breathRecover, (float)delta, canHold,
                out _, out bool gasp);
            if (gasp)
            {
                _hud.ShowToast(Loc.T("You gasp for air. It heard you.", "Вы срываетесь на вздох. Оно услышало."));
                _audio.PlayCue("deny", 0.4f);
                if (!resting) _being.Investigate(_player.GlobalPosition);
            }
        }
        _encounters.Update(delta, _player.GlobalPosition.X, _player.GlobalPosition.Z, pressure);
        TryNoclip();
        int pcx = Mathf.RoundToInt(_player.GlobalPosition.X / Level0.Cell);
        int pcz = Mathf.RoundToInt(_player.GlobalPosition.Z / Level0.Cell);
        bool dark = !_interact.IsCircuitOn(pcx, pcz) || _encounters.BlackoutActive;
        bool unreachable = _survival && SurvivalHound.VentSafe(_player.GlobalPosition);
        _being.Update(delta, _player, _interact, _campaign.Sealed, _hud.ShowToast, pressure,
            dark, _calmTimer > 0f ? 0.45f : 1f, resting, _survival && _holdingBreath, unreachable);
        if (_being.RestBroken) _chaseRestUntil = 0f;
        bool chasing = _being.CurrentState == Being.State.Chase;
        if (_wasChasing && !chasing)
        {
            _survivalEscapes++;
            if (_survival)
            {
                _chaseRestUntil = _survivalTime + 4f + 14f * Mathf.Exp(-2f * pressure);
                if (!_caught) _hud.ShowToast(Loc.T("You lost it. Keep quiet until it stops searching.",
                    "Вы оторвались. Не шумите, пока оно ищет."));
            }
        }
        _wasChasing = chasing;
        if (_survival) _hud.SetSurvivalStatus(SurvivalStatusText(chasing, resting));
        if (_caught) return;
        _presences.Update(delta, _player, _hud.ShowToast);
        UpdateSurvivalHound(delta);
        if (_caught) return;
        UpdateAmbience(delta);
        UpdateFarHunt(delta, resting);
        UpdateWaypoint();

        var id = _interact.TargetId(_player.EyePosition, _player.LookDirection);
        _hud.SetPrompt(_interact.PromptFor(id));

        if (_survival)
        {
            _survivalTime += (float)delta;
            int roomX = Mathf.RoundToInt(_player.GlobalPosition.X / Level0.Cell);
            int roomZ = Mathf.RoundToInt(_player.GlobalPosition.Z / Level0.Cell);
            if (GeneratedWorld.CellKind(roomX, roomZ) != "corridor") _survivalRooms.Add((roomX, roomZ));
            int stage = SurvivalRules.DecayStage(_survivalTime);
            if (stage > _survivalDecayStage)
            {
                _survivalDecayStage = stage;
                _hud.ShowToast(SurvivalRules.DecayText(stage));
                _audio.PlayCue("motor", 0.85f);
                _audio.PlayCue("scan", 0.65f);
                ApplySurvivalDecay();
            }
            if (_nextSightingAt <= 0f)
                _nextSightingAt = _survivalTime + 24f + (float)GD.RandRange(0, 18);
            if (_survivalTime >= _nextSightingAt)
            {
                _nextSightingAt = _survivalTime + 42f + (float)GD.RandRange(0, 34);
                if (!resting && !chasing && !_survivalHound.Active) TrySpawnSighting();
            }
            for (int i = _decoys.Count - 1; i >= 0; i--)
            {
                if (_survivalTime < _decoys[i].Until) continue;
                if (GodotObject.IsInstanceValid(_decoys[i].Node)) _decoys[i].Node.QueueFree();
                _decoys.RemoveAt(i);
            }
            if (_sightingNode != null && GodotObject.IsInstanceValid(_sightingNode) && _survivalTime >= _sightingUntil)
            {
                _sightingNode.QueueFree();
                _sightingNode = null;
            }
        }
        if (_dust != null) _dust.Position = _player.GlobalPosition + new Vector3(0, 1.4f, 0);
        RefreshObjective();
    }

    private string SurvivalStatusText(bool chasing, bool resting)
    {
        if (chasing) return Loc.T("Chased", "Преследование");
        if (_holdingBreath) return Loc.T("Holding breath", "Задержка дыхания");
        if (resting) return Loc.T("Hidden", "Скрытность");
        var state = _being.CurrentState;
        if ((state == Being.State.Investigate || state == Being.State.Search || state == Being.State.Listen)
            && _player.GlobalPosition.DistanceTo(_being.Position) < 20f)
            return Loc.T("It is searching nearby", "Оно ищет рядом");
        if (_calmTimer > 0f) return Loc.T("Calmed", "Спокойствие");
        return "";
    }

    private string SurvivalGoalText()
    {
        if (_survivalTime < SurvivalRules.BadgeSeconds[0])
            return Loc.T($"Goal: {FormatTime(SurvivalRules.BadgeSeconds[0])}",
                $"Цель: {FormatTime(SurvivalRules.BadgeSeconds[0])}");
        if (_survivalTime < SurvivalRules.BadgeSeconds[1])
            return Loc.T($"Goal: {FormatTime(SurvivalRules.BadgeSeconds[1])}",
                $"Цель: {FormatTime(SurvivalRules.BadgeSeconds[1])}");
        if (_survivalRooms.Count < SurvivalRules.BadgeRooms)
            return Loc.T($"Rooms: {_survivalRooms.Count}/{SurvivalRules.BadgeRooms}",
                $"Комнаты: {_survivalRooms.Count}/{SurvivalRules.BadgeRooms}");
        return Loc.T("Goals done", "Цели выполнены");
    }

    private void UpdateSurvivalHound(double delta)
    {
        if (!_survival || _caught) return;
        float dt = (float)delta;
        int cx = Mathf.RoundToInt(_player.GlobalPosition.X / Level0.Cell);
        int cz = Mathf.RoundToInt(_player.GlobalPosition.Z / Level0.Cell);
        bool inVent = SurvivalHound.VentSafe(_player.GlobalPosition);
        bool inDuct = SurvivalHound.Target(cx, cz);
        bool inTight = inDuct || inVent;
        bool inZone = SurvivalHound.Zone(cx, cz) || inVent;
        if (inDuct && !_ductTipQueued && _ductTime < 0.1f && _being.CurrentState != Being.State.Chase
            && !SaveData.SurvivalTipSeen("duct"))
        {
            _ductTipQueued = true;
            SaveData.MarkSurvivalTip("duct");
            _hud.ShowToast(Loc.T(
                "Low ducts are too tight for it. Crouch through, but do not linger: the hound will sniff you out.",
                "В низкий проход оно не пролезет. Пробирайтесь на приседе, но не задерживайтесь: гончая вас вынюхает."));
        }
        if (inZone) _ductAbsent = 0f;
        else _ductAbsent += dt;
        bool cleared = _ductAbsent >= SurvivalHound.ClearSeconds;
        if (inTight) _ductTime += dt;
        else if (cleared) _ductTime = Mathf.Max(0f, _ductTime - dt * 2f);
        if (_ductTime <= 0f) _ductWarned = false;

        if (inTight && _being.CurrentState == Being.State.Chase && !_survivalHound.Active && _ductSummonAt == 0f)
        {
            _ductSummonAt = _survivalTime + SurvivalHound.SummonSeconds;
            _ductWarned = true;
            _hud.ShowToast(Loc.T("Something whistles. The hound is coming for you.", "Существо свистит. Гончая уже идёт за вами."));
            _audio.PlayCue("deny");
        }
        if (!inZone && !_survivalHound.Active && cleared) _ductSummonAt = 0f;
        bool summonReady = _ductSummonAt > 0f && _survivalTime >= _ductSummonAt && inZone;

        if (_ductTime >= SurvivalHound.WarnSeconds && !_ductWarned)
        {
            _ductWarned = true;
            _hud.ShowToast(inVent
                ? Loc.T("Something scratches at the vent shaft.", "В вентиляционной шахте кто-то скребётся.")
                : Loc.T("Something is sniffing at the low passage.", "В низком проходе кто-то принюхивается."));
            _audio.PlayCue("deny");
        }
        if ((_ductTime >= SurvivalHound.SpawnSeconds || summonReady) && !_survivalHound.Active)
        {
            if (_survivalHound.Spawn(this, _player.GlobalPosition))
            {
                _ductSummonAt = 0f;
                _hud.ShowToast(inVent
                    ? Loc.T("The hound is coming up the vent shaft. Get out.", "Гончая лезет по вентиляционной шахте. Уходите.")
                    : Loc.T("The hound is coming through the low passage. Get out.", "Гончая лезет в низкий проход. Уходите."));
                _audio.PlayCue("deny");
            }
        }

        var result = _survivalHound.Update(delta, _player);
        if (cleared && _survivalHound.Active)
        {
            _survivalHound.Dismiss();
            _ductTime = 0f;
            _ductWarned = false;
            _ductSummonAt = 0f;
            _ductAbsent = 0f;
            _hud.ShowToast(Loc.T("The hound lost you.", "Гончая потеряла след."));
        }
        else if (result == "caught")
        {
            FinishCaught(true);
        }
    }

    private void UpdateAmbience(double delta)
    {
        bool sealedPassage = _campaign?.Sealed == true;
        float noclipDistance = 99f;
        {
            int cx = Mathf.RoundToInt(_player.GlobalPosition.X / Level0.Cell);
            int cz = Mathf.RoundToInt(_player.GlobalPosition.Z / Level0.Cell);
            for (int dx = -1; dx <= 1; dx++)
            {
                for (int dz = -1; dz <= 1; dz++)
                {
                    var spot = GeneratedNoclip.InCell(cx + dx, cz + dz);
                    if (spot == null) continue;
                    noclipDistance = Mathf.Min(noclipDistance, FlatDistance(_player.GlobalPosition, spot.Trigger));
                }
            }
        }
        float wingDistance = FlatDistance(_player.GlobalPosition, new Vector3(5 * Level0.Cell, 0, Level0.Cell));
        _audio.Update(delta, _player, _being, sealedPassage, noclipDistance, wingDistance);
        float tension = _being.CurrentState == Being.State.Chase
            ? 1f
            : Mathf.Clamp(1f - _player.GlobalPosition.DistanceTo(_being.Position) / 10f, 0f, 1f);
        _postFx.Update(delta, tension);
    }

    private void RefreshObjective()
    {
        if (_prologueWorld != null)
        {
            _hud.SetObjective(PrologueGoal());
        }
        else if (_survival)
        {
            string bestEn = SaveData.BestSurvival < 0f ? "" : $"  Best {FormatTime(SaveData.BestSurvival)}";
            string bestRu = SaveData.BestSurvival < 0f ? "" : $"  Рекорд {FormatTime(SaveData.BestSurvival)}";
            string goal = SurvivalGoalText();
            string enWater = _survivalAlmonds > 0
                ? $"  [{SaveData.ActionLabel("drop")}] Almond x{_survivalAlmonds}" : "";
            string ruWater = _survivalAlmonds > 0
                ? $"  [{SaveData.ActionLabel("drop")}] Миндаль x{_survivalAlmonds}" : "";
            string en = $"Survival {FormatTime(_survivalTime)}{bestEn}{enWater}\n{goal}";
            string ru = $"Выживание {FormatTime(_survivalTime)}{bestRu}{ruWater}\n{goal}";
            _hud.SetObjective(Loc.T(en, ru));
        }
        else if (_campaign != null)
        {
            _hud.SetObjective(_campaign.Objective());
        }
    }

    private static string FormatTime(float seconds)
    {
        int total = Mathf.Max(0, (int)seconds);
        return $"{total / 60:00}:{total % 60:00}";
    }

    private string ProgressSignature()
    {
        if (_interact == null) return "";
        return $"{_interact.Signals.Count}|{_campaign?.Sealed}|{_interact.RadioOn}|{_interact.CrtOn}|" +
            $"{_interact.Records.Count}|{_interact.Tuner.StationIndex}";
    }

    private JsonArray BuildProgressLog()
    {
        var log = new JsonArray();
        if (_interact == null) return log;
        string signalEvent = "";
        foreach (var signal in _interact.Signals)
        {
            signalEvent = signal switch
            {
                "stop" => "signalStop",
                "voice" => "signalVoice",
                "screen" => "signalScreen",
                _ => "",
            };
            if (signalEvent.Length > 0)
                log.Add(new JsonObject { ["at"] = Math.Round(_levelTime, 3), ["event"] = signalEvent });
        }
        foreach (var record in _interact.Records)
        {
            if (!record.StartsWith("lore-", StringComparison.Ordinal)) continue;
            string lore = record[5..];
            string loreEvent = lore switch
            {
                "async-log" => "loreAsync",
                "meg-notice" => "loreMeg",
                "diary" => "loreDiary",
                "vhs-tape" => "loreTape",
                "almond-water" => "loreAlmond",
                "voice-log" => "loreVoiceLog",
                "async-memo" => "loreAsyncMemo",
                "meg-directive" => "loreMegDirective",
                _ => "",
            };
            if (loreEvent.Length > 0)
                log.Add(new JsonObject { ["at"] = Math.Round(_levelTime, 3), ["event"] = loreEvent });
        }
        return log;
    }

    private JsonObject BuildCampaignProgress()
    {
        var signals = new JsonArray();
        foreach (var signal in _interact.Signals) signals.Add(signal);
        var lore = new JsonArray();
        foreach (var record in _interact.Records)
        {
            if (record.StartsWith("lore-", StringComparison.Ordinal))
                lore.Add(record[5..]);
        }
        string checkpoint = _interact.Signals.Count > 0 ? _interact.Signals[^1] : "spawn";
        return new JsonObject
        {
            ["levelId"] = "level0",
            ["version"] = 1,
            ["seed"] = 42,
            ["checkpoint"] = checkpoint,
            ["elapsed"] = Math.Round(_levelTime, 3),
            ["signals"] = signals,
            ["lore"] = lore,
            ["log"] = BuildProgressLog(),
            ["sealed"] = _campaign?.Sealed == true,
            ["radio"] = _interact.RadioOn,
            ["crt"] = _interact.CrtOn,
            ["state"] = new JsonArray { _interact.Tuner.StationIndex },
            ["distance"] = 0,
        };
    }

    private void RestoreCampaignProgress()
    {
        if (_survival || _interact == null || _campaign == null) return;
        var progress = CampaignStore.Progress();
        if (progress == null) return;
        var signals = JsonStrings(progress["signals"]);
        var lore = JsonStrings(progress["lore"]);
        bool radio = progress["radio"] is JsonValue radioValue && radioValue.TryGetValue<bool>(out var radioOn) && radioOn;
        bool crt = progress["crt"] is JsonValue crtValue && crtValue.TryGetValue<bool>(out var crtOn) && crtOn;
        int station = -1;
        if (progress["state"] is JsonArray state && state.Count > 0 && state[0] is JsonValue stationValue
            && stationValue.TryGetValue<double>(out var savedStation))
            station = (int)savedStation;
        _interact.RestoreCampaign(signals, lore, radio, crt, station);
        bool sealedPassage = progress["sealed"] is JsonValue sealedValue && sealedValue.TryGetValue<bool>(out var sealedOn) && sealedOn;
        if (sealedPassage && _interact.Signals.Count >= 2) _campaign.RestoreSeal();
        if (progress["elapsed"] is JsonValue elapsedValue && elapsedValue.TryGetValue<double>(out var elapsed) && elapsed >= 0)
            _levelTime = (float)elapsed;
        _progressSignature = ProgressSignature();
    }

    private static List<string> JsonStrings(JsonNode node)
    {
        var list = new List<string>();
        if (node is not JsonArray array) return list;
        foreach (var item in array)
        {
            if (item is JsonValue value && value.TryGetValue<string>(out var text) && text.Length > 0)
                list.Add(text);
        }
        return list;
    }

    private bool DropPointFree(Vector3 pos)
    {
        using var shape = new SphereShape3D { Radius = 0.18f };
        using var query = new PhysicsShapeQueryParameters3D
        {
            Shape = shape,
            Transform = new Transform3D(Basis.Identity, pos + new Vector3(0, 0.28f, 0)),
            CollideWithAreas = false,
            CollideWithBodies = true,
        };
        query.Exclude = new Godot.Collections.Array<Rid> { _player.GetRid() };
        return GetWorld3D().DirectSpaceState.IntersectShape(query, 1).Count == 0;
    }

    private void SaveCampaignProgress()
    {
        if (_survival || _interact == null || _caught) return;
        string signature = ProgressSignature();
        if (signature == _progressSignature) return;
        _progressSignature = signature;
        CampaignStore.RememberProgress(BuildCampaignProgress());
        _cloud?.ScheduleSync(1.5);
    }

    private JsonObject BuildCampaignResult(string outcome)
    {
        var signals = new JsonArray();
        foreach (var signal in _interact.Signals) signals.Add(signal);
        var badges = new JsonArray();
        if (outcome == "escaped")
        {
            if (_survivalChases == 0) badges.Add("unseen");
            if (_interact.Signals.Count == 3) badges.Add("explorer");
            if (_survivalAnomalies > 0) badges.Add("observer");
            if (_survivalEscapes > 0) badges.Add("runner");
        }
        string phase = _interact.Signals.Count >= 2
            ? "return"
            : _interact.Signals.Count > 0 || _levelTime >= 120 ? "hunt"
            : _levelTime < 45 ? "intro" : "explore";
        return new JsonObject
        {
            ["levelId"] = "level0",
            ["outcome"] = outcome,
            ["difficulty"] = "normal",
            ["version"] = 1,
            ["seed"] = 42,
            ["elapsed"] = Math.Round(_levelTime, 3),
            ["distance"] = 0,
            ["rooms"] = 0,
            ["events"] = 0,
            ["anomalies"] = _survivalAnomalies,
            ["chases"] = _survivalChases,
            ["escapes"] = _survivalEscapes,
            ["captures"] = outcome == "caught" ? 1 : 0,
            ["badges"] = badges,
            ["signals"] = signals,
            ["log"] = BuildProgressLog(),
            ["phase"] = phase,
            ["sealed"] = _campaign?.Sealed == true,
            ["radio"] = _interact.RadioOn,
            ["crt"] = _interact.CrtOn,
        };
    }

    private void HandleCue(string cue)
    {
        if (cue == "voice")
        {
            _audio.PlayGreeter();
            return;
        }
        _audio.PlayCue(cue);
    }

    private void HandleCaught() => FinishCaught(false);

    private void FinishCaught(bool hound)
    {
        if (_caught) return;
        _caught = true;
        UpdateInputState();
        _audio.PlayCue("deny");
        if (hound) _survivalHound.Dismiss();
        if (_survival)
        {
            SaveData.RecordSurvival(_survivalTime);
            _cloud?.QueueSurvival(_survivalTime, _survivalRooms.Count, _survivalChases,
                _survivalEscapes, _survivalAnomalies);
            string lead = hound
                ? Loc.T("The hound dragged you out of the low passage.\n", "Гончая вытащила вас из низкого прохода.\n")
                : Loc.T("The Being caught you.\n", "Существо поймало вас.\n");
            var badges = SurvivalRules.Badges(_survivalTime, _survivalRooms.Count, _survivalEscapes, _survivalAnomalies);
            string badgeLine = badges.Length > 0
                ? "\n" + Loc.T("Badges: ", "Награды: ") + string.Join(", ", badges.Select(SurvivalRules.BadgeName))
                : "";
            _hud.ShowEnding(Loc.T("SURVIVAL ENDED", "ВЫЖИВАНИЕ ЗАВЕРШЕНО"),
                lead + Loc.T($"Time {FormatTime(_survivalTime)}  rooms {_survivalRooms.Count}  chases {_survivalChases}\nBest {FormatTime(SaveData.BestSurvival)}",
                    $"Время {FormatTime(_survivalTime)}  комнат {_survivalRooms.Count}  погонь {_survivalChases}\nРекорд {FormatTime(SaveData.BestSurvival)}")
                + badgeLine);
        }
        else
        {
            var result = BuildCampaignResult("caught");
            CampaignStore.RememberResult(result);
            _cloud?.QueueRun(result);
            SaveCampaignProgress();
            _audio.Caption(Loc.T("It catches you.", "Оно настигает вас."), 2f);
            _hud.ShowEnding(Loc.T("IT FOUND YOU", "ВАС НАШЛИ"),
                Loc.T("The tall figure catches you in the yellow halls. It does not let go.",
                    "Высокая фигура настигает вас в жёлтых коридорах. Она не отпускает."));
        }
    }

    private void BuildEnvironment(bool prologue = false)
    {
        var bg = prologue ? new Color("#0b0e12") : new Color("#16140e");
        var env = new Godot.Environment
        {
            BackgroundMode = Godot.Environment.BGMode.Color,
            BackgroundColor = bg,
            AmbientLightSource = Godot.Environment.AmbientSource.Color,
            AmbientLightColor = prologue ? new Color("#b9c6d6") : new Color("#fff2c8"),
            AmbientLightEnergy = prologue ? 0.42f : 0.2f,
            FogEnabled = true,
            FogMode = Godot.Environment.FogModeEnum.Exponential,
            FogDensity = prologue ? 0.012f : 0.038f,
            FogLightColor = bg,
            FogLightEnergy = 1f,
            FogSunScatter = 0f,
            TonemapMode = Godot.Environment.ToneMapper.Aces,
            TonemapExposure = prologue ? 1.08f : 1.03f,
            GlowEnabled = true,
            GlowIntensity = 0.55f,
            GlowStrength = 1.0f,
            GlowBloom = 0.15f,
            GlowHdrThreshold = 0.86f,
            GlowHdrScale = 1f,
            GlowBlendMode = Godot.Environment.GlowBlendModeEnum.Additive,
            SsaoEnabled = true,
            SsaoRadius = 1.1f,
            SsaoIntensity = 1.4f,
        };
        // Soft neutral radiance for metal and wet PBR surfaces, like RoomEnvironment in the web build.
        var skyMat = new ProceduralSkyMaterial
        {
            SkyTopColor = prologue ? new Color("#5b6a7c") : new Color("#93886c"),
            SkyHorizonColor = prologue ? new Color("#9fb0c4") : new Color("#d8c9a0"),
            GroundHorizonColor = prologue ? new Color("#59636b") : new Color("#6e644c"),
            GroundBottomColor = prologue ? new Color("#343b40") : new Color("#3e3729"),
            SkyEnergyMultiplier = prologue ? 0.6f : 0.5f,
            GroundEnergyMultiplier = 0.45f,
            SunAngleMax = 30f,
        };
        env.Sky = new Sky { SkyMaterial = skyMat, RadianceSize = Sky.RadianceSizeEnum.Size128 };
        env.ReflectedLightSource = Godot.Environment.ReflectionSource.Sky;
        _env = env;
        var worldEnv = new WorldEnvironment { Environment = env };
        AddChild(worldEnv);
    }

    private async void CaptureScreenshot(string path)
    {
        await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
        await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
        await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
        using var image = GetViewport().GetTexture().GetImage();
        var result = image.SavePng(path);
        if (result == Error.Ok) GD.Print($"Screenshot saved: {path}");
        else GD.PushError($"Could not save screenshot to {path}: {result}");
        Quit(result == Error.Ok ? 0 : 1);
    }

    private async void Quit(int exitCode = 0)
    {
        SetProcess(false);
        _audio.StopAll();
        // Keep the mixer alive briefly so it can retire the stopped MP3 playbacks.
        var tree = GetTree();
        await ToSignal(tree.CreateTimer(0.1), SceneTreeTimer.SignalName.Timeout);
        tree.Quit(exitCode);
    }
}
