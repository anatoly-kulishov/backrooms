using System.Collections.Generic;
using Backrooms.World;
using Godot;

namespace Backrooms.Game;

/// <summary>
/// AStarGrid2D over a doubled lattice. Rooms occupy even coordinates and each
/// portal occupies the midpoint of its two rooms, independent of travel direction.
/// </summary>
public sealed class BeingNav
{
    private const int RegionMargin = 8;
    private static readonly Vector2I ShiftPortal = new(2, 1); // (1,0) to (1,1)
    private readonly Dictionary<Vector2I, Vector3> _portals = new();
    private readonly HashSet<(int, int)> _stageCells;
    private readonly List<Vector3> _centers = new();
    private readonly AStarGrid2D _grid = new() { DiagonalMode = AStarGrid2D.DiagonalModeEnum.Never };
    private Rect2I _region;
    private bool _sealed;
    private Vector2I _lastStart;
    private Vector3 _lastTarget;
    private IReadOnlyList<Vector3> _lastPath;

    public IReadOnlyList<Vector3> Centers => _centers;

    public BeingNav(CorePlan core)
    {
        foreach (var links in new[] { Level0.Links, Level0.WingLinkPairs })
        {
            foreach (var (ax, az, bx, bz) in links)
            {
                var door = core.GetOpening(ax, az, bx, bz);
                if (door.Width > 0) AddPortal(ax, az, bx, bz, door.Offset);
            }
        }
        foreach (var (ax, az, bx, bz) in Level0.Gateways) AddPortal(ax, az, bx, bz);
        InitRooms(Level0.Cells, Level0.WingCells, Level0.ExtraCells);
    }

    public BeingNav(StagePlan stage)
    {
        _stageCells = new(stage.Cells);
        foreach (var (ax, az, bx, bz) in stage.Links) AddPortal(ax, az, bx, bz);
        InitRooms(stage.Cells);
    }

    private void InitRooms(params (int X, int Z)[][] sets)
    {
        _region = new Rect2I(RoomId(sets[0][0].X, sets[0][0].Z), Vector2I.One);
        foreach (var set in sets)
        {
            foreach (var (x, z) in set)
            {
                _centers.Add(new Vector3(x * Level0.Cell, 0, z * Level0.Cell));
                _region = _region.Merge(new Rect2I(RoomId(x, z), Vector2I.One));
            }
        }
        if (_stageCells == null) _region = _region.Grow(RegionMargin * 2);
    }

    private void AddPortal(int ax, int az, int bx, int bz, float offset = 0)
    {
        var id = new Vector2I(ax + bx, az + bz);
        var shift = ax == bx ? Vector3.Right : Vector3.Back;
        _portals[id] = LatticeWorld(id) + shift * offset;
    }

    private bool EdgeOpen(int ax, int az, int bx, int bz)
    {
        if (_portals.ContainsKey(new Vector2I(ax + bx, az + bz))) return true;
        return _stageCells == null && GeneratedWorld.EdgeOpen(ax, az, bx, bz);
    }

    public Vector3 NearestCenter(Vector3 position)
    {
        Vector3 best = position;
        float bestDist = float.MaxValue;
        foreach (var c in _centers)
        {
            float d = c.DistanceSquaredTo(position);
            if (d < bestDist) { bestDist = d; best = c; }
        }
        return best;
    }

    private static Vector2I RoomId(int x, int z) => new(x * 2, z * 2);

    private static Vector2I RoomId(Vector3 p) =>
        RoomId(Mathf.RoundToInt(p.X / Level0.Cell), Mathf.RoundToInt(p.Z / Level0.Cell));

    private static Vector3 LatticeWorld(Vector2I id) =>
        new(id.X * Level0.Cell / 2f, 0, id.Y * Level0.Cell / 2f);

    /// <summary>Returns an empty route when there is no walkable path.</summary>
    public IReadOnlyList<Vector3> FindPath(Vector3 from, Vector3 to, bool sealedPassage)
    {
        var start = RoomId(from);
        var goal = RoomId(to);
        if (_stageCells != null && (!_stageCells.Contains((start.X / 2, start.Y / 2)) ||
            !_stageCells.Contains((goal.X / 2, goal.Y / 2)))) return [];
        if (start == goal) return [to];

        EnsureGrid(start, goal, sealedPassage);
        // The HUD requests the same route every frame while the player stays in a room.
        if (_lastPath != null && _lastStart == start && _lastTarget == to) return _lastPath;
        var ids = _grid.GetIdPath(start, goal);
        var path = new List<Vector3>(ids.Count);
        for (int i = 1; i < ids.Count - 1; i++)
        {
            var id = ids[i];
            path.Add(_portals.TryGetValue(id, out var portal) ? portal : LatticeWorld(id));
        }
        if (ids.Count > 1) path.Add(to);
        _lastStart = start;
        _lastTarget = to;
        _lastPath = path;
        return path;
    }

    private void EnsureGrid(Vector2I start, Vector2I goal, bool sealedPassage)
    {
        if (!_region.HasPoint(start) || !_region.HasPoint(goal))
        {
            var required = new Rect2I(start, Vector2I.One).Merge(new Rect2I(goal, Vector2I.One)).Grow(RegionMargin * 2);
            _region = _region.Merge(required);
        }
        bool rebuild = _grid.Region != _region;
        if (rebuild) BuildGrid();
        if (!rebuild && _sealed == sealedPassage) return;
        _lastPath = null;
        _sealed = sealedPassage;
        if (_stageCells == null) _grid.SetPointSolid(ShiftPortal, sealedPassage);
    }

    private void BuildGrid()
    {
        _grid.Region = _region;
        _grid.Update();
        _grid.FillSolidRegion(_region, true);

        for (int x = _region.Position.X / 2; 2 * x < _region.End.X; x++)
        {
            for (int z = _region.Position.Y / 2; 2 * z < _region.End.Y; z++)
            {
                if (_stageCells != null && !_stageCells.Contains((x, z))) continue;
                _grid.SetPointSolid(RoomId(x, z), false);
                if (2 * (x + 1) < _region.End.X && EdgeOpen(x, z, x + 1, z))
                    _grid.SetPointSolid(new Vector2I(x * 2 + 1, z * 2), false);
                if (2 * (z + 1) < _region.End.Y && EdgeOpen(x, z, x, z + 1))
                    _grid.SetPointSolid(new Vector2I(x * 2, z * 2 + 1), false);
            }
        }
    }
}
