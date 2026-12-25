using System;
using System.Collections.Generic;
using System.Linq;
using Backrooms.World;
using Godot;

namespace Backrooms.Game;

/// <summary>
/// Level 0 interactions and campaign state: signals, light switches, radio tuner,
/// CRT devices, greeter voice and journal records.
/// Port of src/level0/game/interact.ts, src/level0/game/run.ts and src/level0/render/lore.ts.
/// </summary>
public sealed class InteractionSystem
{
    public enum Kind { Switch, Faulty, Radio, Crt, StoryCrt, Voice, Lore, Almond, Exit }

    public sealed class Spot
    {
        public string Id;
        public Kind Kind;
        public string Label;
        public string LabelRu;
        public Vector3 Position;
        public float Radius;
        public int CellIx, CellIz;
        public string Title = "";
        public string Body = "";
        public string TitleRu = "";
        public string BodyRu = "";
    }

    private readonly CoreLamps.Controller _lamps;
    public readonly Tuner Tuner = new();
    private readonly List<Spot> _spots = new();
    private readonly Dictionary<string, bool> _states = new();
    private readonly Dictionary<string, bool> _circuits = new();
    private readonly List<string> _signals = new();
    private readonly List<string> _records = new();

    private Node3D _devicesRoot;
    private readonly Dictionary<string, (Spot Spot, Node3D Node)> _dynamicSpots = new();
    private readonly Dictionary<(int, int), string> _generatedAlmonds = new();
    private readonly HashSet<string> _consumedAlmonds = new();
    private readonly HashSet<(int, int)> _alteredCells = new();
    private int _encounterCrtCount;
    private bool _radioOn, _crtOn, _storyOn;
    private Label3D _radioLabel;
    private Label3D _crtLabel;
    private Label3D _storyLabel;
    private OmniLight3D _crtLight;
    private OmniLight3D _storyLight;
    private StandardMaterial3D _crtScreenMat;
    private readonly int _seed;

    public event Action<string> OnMessage;
    public event Action OnChanged;
    public event Action<string, string> OnEnding;
    public event Action<string> OnCue;
    public event Action<string, Vector3> OnDeviceOn;
    public event Action<float> OnSteady;
    public event Action<string, Vector3> OnLoreOutcome;
    public event Func<bool> OnAlmondWater;

    public InteractionSystem(CoreLamps.Controller lamps, int seed = 42)
    {
        _lamps = lamps;
        _seed = seed;
        RegisterSpots();
    }

    public bool Survival { get; init; }
    public IReadOnlyList<string> Signals => _signals;
    public IReadOnlyList<string> Records => _records;
    public bool RadioOn => _radioOn;
    public bool CrtOn => _crtOn;
    public bool HasSignal(string signal) => _signals.Contains(signal);
    public bool HasRecord(string id) => _records.Contains(id);

    public static string SignalDisplayName(string signal) => signal switch
    {
        "stop" => Loc.T("electricity", "электричество"),
        "voice" => Loc.T("voice", "голос"),
        "screen" => Loc.T("screen", "экран"),
        _ => signal,
    };

    private static Vector3 WallPlatePoint(float x, float y, float z, int axis)
    {
        if (axis == 1) return new Vector3(x + (x > 0 ? -0.08f : 0.08f), y, z);
        return new Vector3(x, y, z + (z > 0 ? -0.08f : 0.08f));
    }

    private void RegisterSpots()
    {
        _spots.Add(new Spot
        {
            Id = "radio", Kind = Kind.Radio, Label = "Radio", LabelRu = "Радио",
            Position = new Vector3(Props.RadioCrate.X, Props.RadioCrate.H + 0.14f, Props.RadioCrate.Z),
            Radius = 2.3f,
        });
        _spots.Add(new Spot
        {
            Id = "crt", Kind = Kind.Crt, Label = "CRT", LabelRu = "Телевизор",
            Position = new Vector3(Props.CrtCrate.X, Props.CrtCrate.H + 0.23f, Props.CrtCrate.Z),
            Radius = 2.4f,
        });

        string[] switchIds = { "switch-start-south", "switch-start-east", "switch-north-west", "switch-start-west-faulty", "switch-stop" };
        for (int i = 0; i < Props.Switches.Length; i++)
        {
            var plate = Props.Switches[i];
            var point = WallPlatePoint(plate.X, plate.Y, plate.Z, plate.Axis);
            bool faulty = i == 3;
            int ix = 0;
            int iz = i < 2 ? 0 : 1;
            if (i == 4) { ix = 0; iz = 2; }
            _spots.Add(new Spot
            {
                Id = switchIds[i],
                Kind = faulty ? Kind.Faulty : Kind.Switch,
                Label = i == 4 ? "Switch the light by STOP" : "Light switch",
                LabelRu = i == 4 ? "Переключить свет у STOP" : "Выключатель",
                Position = point,
                Radius = 2.1f,
                CellIx = ix, CellIz = iz,
            });
        }

        var lore = new (string Id, float X, float Y, float Z, float Radius, string Label, string LabelRu, string Title, string Body, string TitleRu, string BodyRu)[]
        {
            ("meg-notice", -(Level0.Cell / 2f + Level0.NoclipWidth / 2f) / 2f, 1.45f, -Level0.Cell / 2f + Level0.Wall + 0.36f, 2.2f,
                "Read the M.E.G. paper", "Прочитать бумагу M.E.G.",
                "M.E.G. Notice",
                "Keep calm. Do not run unless it has already seen you. Almond water dulls panic and softens your steps for a short while. Stay still in a crouch when it listens. The white door in the east wing opens only for those who carry the truth.",
                "Объявление M.E.G.",
                "Сохраняйте спокойствие. Не бегите, если оно ещё не заметило вас. Миндальная вода притупляет панику и на время делает шаги тише. Замрите в приседе, когда оно прислушивается. Белая дверь в восточном крыле открывается только тем, кто несёт правду."),
            ("almond-water", Level0.Cell * 1.27f, 0.68f, Level0.Cell * 0.34f, 2.2f,
                "Take the almond water", "Взять миндальную воду",
                "Almond Water",
                "A sealed bottle, still cold. The label is hand written: Drink when your hands shake. It does not make you invisible, only quieter. It smells faintly of almonds.",
                "Миндальная вода",
                "Запечатанная бутылка, ещё холодная. Этикетка подписана от руки: «Пей, когда дрожат руки. Это не сделает тебя невидимым, только тише». Слабо пахнет миндалём."),
            ("diary", Level0.Cell + 1.5f, 0.78f, Level0.Cell - 1.5f, 2.3f,
                "Read the wanderer's diary", "Прочитать дневник странника",
                "Wanderer's Diary",
                "Day nine. I stopped counting rooms. The tall one does not see well when I freeze and keep low. It follows sound, so I walk on carpet and hold my breath near the air ducts. I left a tape on the crate south of here.",
                "Дневник странника",
                "День девятый. Я перестал считать комнаты. Высокий плохо видит, когда я замираю и держусь низко. Он идёт на звук, поэтому я хожу по ковру и задерживаю дыхание у воздуховодов. Кассету я оставил на ящике южнее."),
            ("vhs-tape", Level0.Cell * 2.35f, 0.62f, Level0.Cell * 0.35f, 2.2f,
                "Take the VHS tape", "Взять кассету VHS",
                "Tape from the camcorder",
                "Camcorder recovery. A researcher counts backward from ten, then a second voice whispers the same numbers one beat late. The picture rolls. Behind the shelves, something tall practices standing still.",
                "Кассета из камкордера",
                "Запись с камкордера. Исследователь считает от десяти, затем второй голос шепчет те же числа на такт позже. Картинка плывёт. За стеллажами что-то высокое учится стоять неподвижно."),
            ("async-log", 4 * Level0.Cell - 1.74f, 1.18f, Level0.Cell / 2f - Level0.Wall - 0.16f, 2.4f,
                "Read the ASYNC field log", "Прочитать полевой журнал ASYNC",
                "ASYNC Field Log 04",
                "Threshold test 12. The rooms repeat beyond the service level. The subject heard the hum before we opened the door. Do not follow voices that know your name. If the tape survives, bring it to the white door in the east wing.",
                "Полевой журнал ASYNC 04",
                "Испытание порога 12. Комнаты повторяются за служебным этажом. Испытуемый услышал гул раньше, чем мы открыли дверь. Не идите на голоса, которые знают ваше имя. Если кассета уцелеет, отнесите её к белой двери в восточном крыле."),
            ("voice-log", Level0.Cell - 1.5f, 0.28f, Level0.Cell - 1.5f, 2.0f,
                "Play the voice recorder", "Проиграть диктофон",
                "Voice recorder · ASYNC survey 03",
                "Playback: 'Hello. Welcome.' Then the same voice repeats it one beat late. A researcher whispers: 'It learns the greeting from anyone who answers. Do not answer it. Team Two answered. We hear them every night, welcoming us back.'",
                "Диктофон · отчёт ASYNC 03",
                "Воспроизведение: «Здравствуйте. Добро пожаловать». Затем тот же голос повторяет фразу на такт позже. Исследователь шепчет: «Оно перенимает приветствие у каждого, кто ответит. Не отвечайте ему. Вторая группа ответила. Мы слышим их каждую ночь, как они приветствуют нас»."),
            ("async-memo", 5 * Level0.Cell + 1.36f, 0.88f, 2 * Level0.Cell + 0.95f, 2.2f,
                "Read the ASYNC memo", "Прочитать служебную записку ASYNC",
                "ASYNC internal memo · threshold control",
                "To all survey teams: the room changes are not random. The complex answers a voice it recognises. Carry the memo face down. Reading it aloud marks your position for the tall subject.",
                "Служебная записка ASYNC · контроль порога",
                "Всем полевым группам: изменения комнат не случайны. Комплекс отвечает на знакомый ему голос. Несите записку текстом вниз. Прочитанная вслух, она выдаёт ваше положение высокому объекту."),
            ("meg-directive", -Level0.Cell * 0.28f + 0.14f, 0.43f, Level0.Cell * 2.15f + 0.02f, 2.1f,
                "Read the M.E.G. directive", "Прочитать директиву M.E.G.",
                "M.E.G. field directive 12",
                "If your hands shake, stop and read this twice. Count the lamps. Keep your breath slow. Fear is loud in these rooms; a steady walker leaves no trail for it to follow. Almond water helps, but calm helps first.",
                "Полевая директива M.E.G. 12",
                "Если дрожат руки, остановитесь и прочитайте это дважды. Посчитайте лампы. Дышите медленнее. Страх здесь звучит громко; спокойный путник не оставляет ему следа. Миндальная вода помогает, но спокойствие помогает раньше."),
        };
        foreach (var item in lore)
        {
            _spots.Add(new Spot
            {
                Id = "lore-" + item.Id, Kind = Kind.Lore,
                Label = item.Label, LabelRu = item.LabelRu,
                Position = new Vector3(item.X, item.Y, item.Z),
                Radius = item.Radius, Title = item.Title, Body = item.Body,
                TitleRu = item.TitleRu, BodyRu = item.BodyRu,
            });
        }

        // Greeter in the bare north room (2,-1).
        _spots.Add(new Spot
        {
            Id = "story-voice", Kind = Kind.Voice, Label = "Record the voice", LabelRu = "Записать голос",
            Position = new Vector3(2 * Level0.Cell, 1.35f, -Level0.Cell), Radius = 2.2f,
        });
        // Signal TV in the freight wing room (5,1).
        _spots.Add(new Spot
        {
            Id = "story-crt", Kind = Kind.StoryCrt, Label = "Clear the interference", LabelRu = "Погасить помехи",
            Position = new Vector3(5 * Level0.Cell - 1.2f, 1.26f, Level0.Cell + 1.7f), Radius = 2.4f,
        });
        // White reality door on the south wall of wing cell (5,2).
        _spots.Add(new Spot
        {
            Id = "reality-exit", Kind = Kind.Exit, Label = "Try the white door", LabelRu = "Попробовать белую дверь",
            Position = new Vector3(5 * Level0.Cell + (Level0.Cell + Level0.Door) / 4f, 1.2f,
                2 * Level0.Cell - Level0.Cell / 2f + 0.72f),
            Radius = 2.4f,
        });
    }

    public Spot FindSpot(string id) => _spots.FirstOrDefault(s => s.Id == id);

    public bool IsCircuitOn(int ix, int iz) =>
        !_circuits.TryGetValue($"{ix},{iz}", out var on) || on;

    private static float YawFor(float x, float z) => Mathf.Atan2(-x, -z);

    public void BuildDevices(Node parent)
    {
        var root = new Node3D { Name = "Interactables" };
        parent.AddChild(root);
        _devicesRoot = root;

        // Portable radio on the south-west crate.
        var radioYaw = YawFor(Props.RadioCrate.X, Props.RadioCrate.Z);
        Props.PlaceModel(root, "radio", new Vector3(Props.RadioCrate.X, Props.RadioCrate.H, Props.RadioCrate.Z),
            new Vector3(0, radioYaw, 0), folder: "devices");
        _radioLabel = MakeLabel(root, new Vector3(Props.RadioCrate.X, Props.RadioCrate.H + 0.62f, Props.RadioCrate.Z));

        // CRT on the south-east crate.
        var crtYaw = YawFor(Props.CrtCrate.X, Props.CrtCrate.Z);
        _crtScreenMat = new StandardMaterial3D
        {
            AlbedoColor = new Color("#8fb79b"),
            EmissionEnabled = true,
            Emission = new Color("#7fa68a"),
            EmissionEnergyMultiplier = 0f,
            Roughness = 0.25f,
        };
        var crt = Props.PlaceModel(root, "crt", new Vector3(Props.CrtCrate.X, Props.CrtCrate.H, Props.CrtCrate.Z),
            new Vector3(0, crtYaw, 0), folder: "devices");
        if (crt != null) ApplyScreenMaterial(crt, _crtScreenMat);
        _crtLabel = MakeLabel(root, new Vector3(Props.CrtCrate.X, Props.CrtCrate.H + 0.78f, Props.CrtCrate.Z));
        _crtLight = new OmniLight3D
        {
            Position = new Vector3(Props.CrtCrate.X, Props.CrtCrate.H + 0.5f, Props.CrtCrate.Z),
            LightColor = new Color("#9fc8ad"),
            LightEnergy = 0f,
            OmniRange = 3.6f,
            OmniAttenuation = 1.8f,
        };
        root.AddChild(_crtLight);

        // Signal TV on a crate in the wing.
        var storyPos = new Vector3(5 * Level0.Cell - 1.2f, 0, Level0.Cell + 1.7f);
        Props.Box(root, new Vector3(0.8f, 0.48f, 0.58f), new Vector3(storyPos.X, 0.24f, storyPos.Z),
            new StandardMaterial3D { AlbedoColor = new Color("#6a6558"), Roughness = 0.92f });
        Props.PlaceModel(root, "crt", new Vector3(storyPos.X, 0.48f, storyPos.Z),
            new Vector3(0, -Mathf.Pi / 2f, 0), folder: "devices");
        _storyLabel = MakeLabel(root, new Vector3(storyPos.X, 1.28f, storyPos.Z));
        _storyLight = new OmniLight3D
        {
            Position = new Vector3(storyPos.X - 0.3f, 1.0f, storyPos.Z),
            LightColor = new Color("#9fc8ad"),
            LightEnergy = 0f,
            OmniRange = 3.6f,
            OmniAttenuation = 1.8f,
        };
        root.AddChild(_storyLight);

        // Cardboard greeter standee in (2,-1).
        Props.PlaceModel(root, "greeter", new Vector3(2 * Level0.Cell, 0, -Level0.Cell), Vector3.Zero);

        // White reality door in the east wing.
        var doorX = 5 * Level0.Cell + (Level0.Cell + Level0.Door) / 4f;
        var doorZ = 2 * Level0.Cell - Level0.Cell / 2f + 0.04f;
        Props.Box(root, new Vector3(1.02f, 2.12f, 0.05f), new Vector3(doorX, 1.12f, doorZ),
            new StandardMaterial3D { AlbedoColor = new Color("#e8e4d8"), Roughness = 0.72f }, "reality-door");
        Props.Box(root, new Vector3(0.05f, 0.16f, 0.06f), new Vector3(doorX + 0.36f, 1.05f, doorZ + 0.05f),
            new StandardMaterial3D { AlbedoColor = new Color("#9a8f6a"), Roughness = 0.4f, Metallic = 0.6f });
        Props.Box(root, new Vector3(1.16f, 0.08f, 0.09f), new Vector3(doorX, 2.22f, doorZ),
            new StandardMaterial3D { AlbedoColor = new Color("#d8d4c8"), Roughness = 0.8f });

        // Record markers.
        foreach (var spot in _spots.Where(s => s.Kind == Kind.Lore))
        {
            if (spot.Id is "lore-voice-log" or "lore-async-memo" or "lore-meg-directive") continue;
            var kindColor = spot.Id.Contains("almond") ? "#d8d4c4"
                : spot.Id.Contains("vhs") ? "#17161a"
                : "#ddd6c0";
            if (spot.Id.Contains("almond"))
            {
                var bottle = new MeshInstance3D
                {
                    Mesh = new CylinderMesh { TopRadius = 0.035f, BottomRadius = 0.045f, Height = 0.26f, RadialSegments = 10 },
                    MaterialOverride = new StandardMaterial3D { AlbedoColor = new Color(kindColor), Roughness = 0.7f },
                    Position = spot.Position + new Vector3(0, -0.1f, 0),
                };
                root.AddChild(bottle);
            }
            else
            {
                Props.Box(root, spot.Id.Contains("vhs")
                    ? new Vector3(0.19f, 0.04f, 0.11f)
                    : new Vector3(0.28f, 0.36f, 0.02f), spot.Position,
                    new StandardMaterial3D { AlbedoColor = new Color(kindColor), Roughness = 0.9f }, spot.Id);
            }
        }
    }

    private static string AlmondCalmText() =>
        Loc.T("The almond water steadies you. Your steps are quieter for a while.",
            "Миндальная вода успокаивает. Некоторое время ваши шаги тише.");

    private Node3D CreateAlmondNode(Vector3 position, float yaw)
    {
        var holder = new Node3D { Position = position, Rotation = new Vector3(0, yaw, 0) };
        _devicesRoot.AddChild(holder);
        Props.Box(holder, new Vector3(0.42f, 0.42f, 0.36f), new Vector3(0, 0.21f, 0),
            new StandardMaterial3D { AlbedoColor = new Color("#7b6240"), Roughness = 0.86f }, "generated-almond-crate");
        Props.PlaceModel(holder, "almond", new Vector3(0, 0.42f, 0), Vector3.Zero, folder: "models");
        return holder;
    }

    /// <summary>Stream generated almond water bottles in loaded cells and remove unloaded ones.</summary>
    public void SyncGeneratedAlmonds(IEnumerable<(int, int)> cells)
    {
        if (_devicesRoot == null) return;
        var loaded = new HashSet<(int, int)>(cells);
        foreach (var pair in new List<KeyValuePair<(int, int), string>>(_generatedAlmonds))
        {
            if (loaded.Contains(pair.Key) && _dynamicSpots.ContainsKey(pair.Value)) continue;
            RemoveDynamicSpot(pair.Value);
            _generatedAlmonds.Remove(pair.Key);
        }
        foreach (var (ix, iz) in loaded)
        {
            if (_generatedAlmonds.ContainsKey((ix, iz))) continue;
            if (GeneratedWorld.IsAuthored(ix, iz) || _alteredCells.Contains((ix, iz))) continue;
            if (!FurnitureLayer.AlmondAt(ix, iz, out var position, out var yaw)) continue;
            string id = $"generated-almond-{ix},{iz}";
            if (_consumedAlmonds.Contains(id)) continue;
            var node = CreateAlmondNode(position, yaw);
            var spot = new Spot
            {
                Id = id, Kind = Kind.Almond,
                Label = "Take the almond water", LabelRu = "Взять миндальную воду",
                Position = position + new Vector3(0, 0.58f, 0), Radius = 2f,
                CellIx = ix, CellIz = iz,
            };
            _spots.Add(spot);
            _dynamicSpots[id] = (spot, node);
            _generatedAlmonds[(ix, iz)] = id;
        }
    }

    /// <summary>Spawn an interactive CRT for a generated-hall encounter.</summary>
    public void AddEncounterCrt(Vector3 position, float yaw)
    {
        if (_devicesRoot == null) return;
        string id = $"encounter-crt-{++_encounterCrtCount}";
        var holder = new Node3D { Position = position, Rotation = new Vector3(0, yaw, 0) };
        _devicesRoot.AddChild(holder);
        Props.Box(holder, new Vector3(0.8f, 0.48f, 0.58f), new Vector3(0, 0.24f, 0),
            new StandardMaterial3D { AlbedoColor = new Color("#6a6558"), Roughness = 0.92f }, "encounter-crt-crate");
        Props.PlaceModel(holder, "crt", new Vector3(0, 0.48f, 0), Vector3.Zero, folder: "devices");
        holder.AddChild(new OmniLight3D
        {
            Position = new Vector3(0, 0.95f, 0.25f),
            LightColor = new Color("#9fc8ad"),
            LightEnergy = 0.45f,
            OmniRange = 3.6f,
            OmniAttenuation = 1.8f,
        });
        var spot = new Spot
        {
            Id = id, Kind = Kind.Crt,
            Label = "Turn off the CRT", LabelRu = "Выключить телевизор",
            Position = position + new Vector3(0, 1.26f, 0), Radius = 2.4f,
            CellIx = Mathf.RoundToInt(position.X / Level0.Cell),
            CellIz = Mathf.RoundToInt(position.Z / Level0.Cell),
        };
        _spots.Add(spot);
        _dynamicSpots[id] = (spot, holder);
    }

    /// <summary>Remove generated pickups and encounter CRTs from a changed room.</summary>
    public void RemoveGeneratedInCell(int ix, int iz)
    {
        _alteredCells.Add((ix, iz));
        foreach (var pair in new List<KeyValuePair<string, (Spot Spot, Node3D Node)>>(_dynamicSpots))
        {
            if (pair.Value.Spot.CellIx != ix || pair.Value.Spot.CellIz != iz) continue;
            if (pair.Value.Spot.Kind == Kind.Almond) _consumedAlmonds.Add(pair.Key);
            RemoveDynamicSpot(pair.Key);
        }
        _generatedAlmonds.Remove((ix, iz));
    }

    private void RemoveDynamicSpot(string id)
    {
        if (!_dynamicSpots.Remove(id, out var item)) return;
        _spots.Remove(item.Spot);
        if (GodotObject.IsInstanceValid(item.Node)) item.Node.QueueFree();
    }

    private static Label3D MakeLabel(Node parent, Vector3 position)
    {
        var label = new Label3D
        {
            Position = position,
            Billboard = BaseMaterial3D.BillboardModeEnum.Enabled,
            FontSize = 40,
            PixelSize = 0.0014f,
            Modulate = new Color("#c9ffe1"),
            OutlineSize = 8,
            OutlineModulate = new Color(0, 0, 0, 0.8f),
            Text = "",
            Visible = false,
        };
        parent.AddChild(label);
        return label;
    }

    private static void ApplyScreenMaterial(Node node, Material mat)
    {
        if (node is MeshInstance3D mesh && mesh.Mesh != null)
        {
            var matName = mesh.GetSurfaceOverrideMaterialCount() > 0 ? "" : "";
            // Replace the screen primitive by material name when present.
            for (int i = 0; i < mesh.Mesh.GetSurfaceCount(); i++)
            {
                var m = mesh.GetActiveMaterial(i);
                if (m != null && m.ResourceName.ToLowerInvariant().Contains("screen"))
                {
                    mesh.SetSurfaceOverrideMaterial(i, mat);
                }
            }
        }
        foreach (var child in node.GetChildren()) ApplyScreenMaterial(child, mat);
    }

    public string TargetId(Vector3 eye, Vector3 look)
    {
        string best = null;
        float bestScore = float.NegativeInfinity;
        foreach (var spot in _spots)
        {
            if (Survival && spot.Kind is Kind.Voice or Kind.StoryCrt) continue;
            var delta = spot.Position - eye;
            float distance = delta.Length();
            if (distance > spot.Radius || distance < 0.05f) continue;
            float dot = delta.Dot(look) / distance;
            if (dot < 0.55f) continue;
            float score = dot - distance * 0.06f;
            if (score > bestScore)
            {
                bestScore = score;
                best = spot.Id;
            }
        }
        return best;
    }

    public string PromptFor(string id)
    {
        var spot = id == null ? null : FindSpot(id);
        if (spot == null) return "";
        if (spot.Kind == Kind.Lore && HasRecord(spot.Id))
            return Survival ? Loc.T("Already found.", "Уже найдено.") : Loc.T("Already recorded", "Уже записано");
        return Loc.Ru ? spot.LabelRu : spot.Label;
    }

    public bool UseTarget(Vector3 eye, Vector3 look)
    {
        var id = TargetId(eye, look);
        if (id == null) return false;
        Use(id);
        return true;
    }

    public void Use(string id)
    {
        var spot = FindSpot(id);
        if (spot == null) return;
        switch (spot.Kind)
        {
            case Kind.Faulty:
                Emit(Loc.T("The switch sparks and refuses to catch.", "Выключатель искрит и не срабатывает."));
                OnCue?.Invoke("deny");
                break;
            case Kind.Switch:
                ToggleCircuit(spot.CellIx, spot.CellIz);
                bool on = IsCircuitOn(spot.CellIx, spot.CellIz);
                _states[id] = on;
                var message = on ? Loc.T("The lights buzz back on.", "Свет снова гудит.") : Loc.T("The lights click off.", "Свет щёлкает и гаснет.");
                if (spot.Id == "switch-stop" && CollectSignal("stop"))
                    message += Loc.T(" Signal recorded: electricity.", " Сигнал записан: электричество.");
                Emit(message);
                OnCue?.Invoke("click");
                break;
            case Kind.Radio:
                PressRadio();
                break;
            case Kind.Crt:
                if (spot.Id.StartsWith("encounter-crt-"))
                {
                    RemoveDynamicSpot(spot.Id);
                    Emit(Loc.T("The interference clears. The screen goes dark.", "Помехи стихают. Экран гаснет."));
                    OnChanged?.Invoke();
                    OnCue?.Invoke("click");
                }
                else ToggleCrt();
                break;
            case Kind.StoryCrt:
                if (!_storyOn)
                {
                    _storyOn = true;
                    bool first = CollectSignal("screen");
                    Emit(first ? Loc.T("Signal recorded: screen.", "Сигнал записан: экран.") : Loc.T("The television hums softly.", "Телевизор тихо гудит."));
                    OnCue?.Invoke("signal");
                }
                else
                {
                    _storyOn = false;
                    Emit(Loc.T("The television goes dark.", "Телевизор гаснет."));
                    OnCue?.Invoke("click");
                }
                OnChanged?.Invoke();
                break;
            case Kind.Voice:
                OnCue?.Invoke("voice");
                if (CollectSignal("voice"))
                    Emit(Loc.T("Signal recorded: voice.", "Сигнал записан: голос."));
                else
                    Emit(Loc.T("This signal is already in your journal.", "Этот сигнал уже есть в журнале."));
                break;
            case Kind.Lore:
                if (_records.Contains(spot.Id))
                {
                    Emit(Survival ? Loc.T("Already found.", "Уже найдено.")
                        : Loc.T("Already recorded in the journal.", "Эта запись уже есть в журнале."));
                    OnCue?.Invoke("click");
                }
                else
                {
                    if (spot.Id == "lore-almond-water" && Survival && OnAlmondWater != null && !OnAlmondWater())
                    {
                        Emit(Loc.T("You cannot carry another bottle.", "Ещё одну бутылку не унести."));
                        OnCue?.Invoke("deny");
                        break;
                    }
                    _records.Add(spot.Id);
                    if (spot.Id == "lore-almond-water")
                    {
                        Emit(AlmondCalmText());
                        OnSteady?.Invoke(30f);
                    }
                    else
                    {
                        string outcome = spot.Id switch
                        {
                            "lore-voice-log" => "recording",
                            "lore-async-memo" => "anomaly",
                            "lore-meg-directive" => "calm",
                            _ => "",
                        };
                        if (outcome.Length > 0)
                        {
                            OnLoreOutcome?.Invoke(outcome, spot.Position);
                        }
                        else
                        {
                            string prefix = Survival ? Loc.T("Found: ", "Найдено: ")
                                : Loc.T("Added to the journal: ", "В журнале появилась запись: ");
                            Emit(prefix + (Loc.Ru ? spot.TitleRu : spot.Title) + ".");
                        }
                    }
                    OnChanged?.Invoke();
                    OnCue?.Invoke("signal");
                }
                break;
            case Kind.Almond:
                if (Survival && OnAlmondWater != null && !OnAlmondWater())
                {
                    Emit(Loc.T("You cannot carry another bottle.", "Ещё одну бутылку не унести."));
                    OnCue?.Invoke("deny");
                    break;
                }
                _consumedAlmonds.Add(spot.Id);
                RemoveDynamicSpot(spot.Id);
                Emit(AlmondCalmText());
                OnSteady?.Invoke(30f);
                OnChanged?.Invoke();
                OnCue?.Invoke("signal");
                break;
            case Kind.Exit:
                if (Survival)
                {
                    Emit(Loc.T("The white door does not open here. Keep moving.", "Белая дверь здесь не открывается. Идите дальше."));
                    OnCue?.Invoke("deny");
                    break;
                }
                int truth = TruthCount();
                if (truth == 3)
                {
                    Emit(Loc.T("The white door gives way.", "Белая дверь поддаётся."));
                    OnCue?.Invoke("open");
                    OnEnding?.Invoke(Loc.T("THE WAY BACK", "ОБРАТНЫЙ ПУТЬ"),
                        Loc.T("You step through the white door into an empty stockroom. The clock has not moved. The hum stops, but your tape still shows rooms that are not there. You made it out. Someone is still walking them.",
                            "Вы шагаете в белую дверь и оказываетесь в пустом складе. Часы не сдвинулись. Гул стихает, но кассета всё ещё показывает комнаты, которых нет. Вы выбрались. Кто-то всё ещё бродит по ним."));
                }
                else
                {
                    Emit(Loc.T($"The white door stays shut. Find the three ASYNC records first ({truth}/3).", $"Белая дверь закрыта. Найдите три записи ASYNC ({truth}/3)."));
                    OnCue?.Invoke("deny");
                }
                break;
        }
        UpdateLabels();
    }

    private int TruthCount()
    {
        int count = 0;
        foreach (var id in new[] { "lore-async-log", "lore-meg-notice", "lore-vhs-tape" })
        {
            if (_records.Contains(id)) count++;
        }
        return count;
    }

    private void PressRadio()
    {
        bool next = Tuner.Press(_radioOn);
        _radioOn = next;
        if (next)
        {
            OnDeviceOn?.Invoke("radio", new Vector3(Props.RadioCrate.X, 0, Props.RadioCrate.Z));
            var dial = Tuner.Dial;
            Emit(dial.HasValue
                ? Loc.T($"The radio catches a station through the static. {dial.Value.Frequency:0.0} {dial.Value.Symbol}", $"Радио ловит станцию сквозь помехи. {dial.Value.Frequency:0.0} {dial.Value.Symbol}")
                : Loc.T("The radio catches a station through the static.", "Радио ловит станцию сквозь помехи."));
        }
        else
        {
            Emit(Loc.T("The radio clicks off.", "Радио щёлкает и выключается."));
        }
        OnCue?.Invoke(next && Tuner.Dial.HasValue ? "tune" : "click");
        OnChanged?.Invoke();
    }

    private void ToggleCrt()
    {
        _crtOn = !_crtOn;
        if (_crtOn) OnDeviceOn?.Invoke("crt", new Vector3(Props.CrtCrate.X, 0, Props.CrtCrate.Z));
        Emit(_crtOn ? Loc.T("The CRT wakes with a dull hum.", "Телевизор оживает с глухим гулом.") : Loc.T("The CRT clicks off.", "Телевизор щёлкает и гаснет."));
        OnCue?.Invoke(_crtOn ? "signal" : "click");
        OnChanged?.Invoke();
    }

    private void ToggleCircuit(int ix, int iz)
    {
        var key = $"{ix},{iz}";
        bool on = !IsCircuitOn(ix, iz);
        _circuits[key] = on;
        _lamps.SetCircuit(ix, iz, on);
    }

    private bool CollectSignal(string signal)
    {
        if (Survival || _signals.Contains(signal)) return false;
        _signals.Add(signal);
        if (_signals.Count == 3)
        {
            Tuner.Unlock(_seed);
            Emit(Loc.T("Three signals. Match the symbol on the radio to the one on the TV.", "Три сигнала. Сверьте знак на радио со знаком на телевизоре."));
        }
        else if (_signals.Count == 2)
        {
            Emit(Loc.T("Two signals. Look away from the passage.", "Два сигнала. Отведите взгляд от прохода."));
        }
        OnChanged?.Invoke();
        return true;
    }

    private void UpdateLabels()
    {
        if (_radioLabel != null)
        {
            _radioLabel.Visible = _radioOn;
            var dial = Tuner.Dial;
            _radioLabel.Text = dial.HasValue ? $"{dial.Value.Frequency:0.0} {dial.Value.Symbol}" : "";
        }
        if (_crtLabel != null)
        {
            _crtLabel.Visible = _crtOn && Tuner.Unlocked;
            _crtLabel.Text = _crtOn && Tuner.Unlocked ? Tuner.Symbol : "";
        }
        if (_crtLight != null) _crtLight.LightEnergy = _crtOn ? 0.55f : 0f;
        if (_crtScreenMat != null)
            _crtScreenMat.EmissionEnergyMultiplier = _crtOn ? 0.9f : 0f;
        if (_storyLabel != null)
        {
            _storyLabel.Visible = _storyOn;
            _storyLabel.Text = _storyOn ? "Signal" : "";
        }
        if (_storyLight != null) _storyLight.LightEnergy = _storyOn ? 0.55f : 0f;
    }

    private void Emit(string message) => OnMessage?.Invoke(message);

    public string BuildJournalText()
    {
        var lines = new List<string> { Loc.T("JOURNAL", "ЖУРНАЛ"), "" };
        lines.Add(Loc.T("Signals: ", "Сигналы: ") + (_signals.Count == 0
            ? Loc.T("none", "нет")
            : string.Join(", ", _signals.Select(SignalDisplayName))));
        if (Tuner.Unlocked) lines.Add(Loc.T("Radio target: ", "Цель радио: ") + Tuner.Symbol);
        lines.Add("");
        lines.Add(Loc.T("Found records:", "Найденные записи:"));
        if (_records.Count == 0) lines.Add(Loc.T("New clues will appear here.", "Здесь появятся найденные подсказки."));
        foreach (var id in _records)
        {
            var spot = FindSpot(id);
            if (spot == null) continue;
            lines.Add("");
            lines.Add(Loc.Ru ? spot.TitleRu : spot.Title);
            lines.Add(Loc.Ru ? spot.BodyRu : spot.Body);
        }
        return string.Join("\n", lines);
    }

    /// <summary>Apply a saved checkpoint without retriggering lore outcomes or device lures.</summary>
    public void RestoreCampaign(IEnumerable<string> signals, IEnumerable<string> lore, bool radio, bool crt, int station)
    {
        foreach (var signal in signals)
        {
            if (signal is "stop" or "voice" or "screen" && !_signals.Contains(signal)) _signals.Add(signal);
        }
        if (_signals.Contains("screen")) _storyOn = true;
        if (_signals.Count == 3) Tuner.Unlock(_seed, station);
        foreach (var id in lore)
        {
            string record = id.StartsWith("lore-", StringComparison.Ordinal) ? id : "lore-" + id;
            if (FindSpot(record) != null && !_records.Contains(record)) _records.Add(record);
        }
        _radioOn = radio;
        _crtOn = crt;
        UpdateLabels();
    }
}
