using Godot;

namespace Backrooms.World;

/// <summary>Physics occupancy probe used by wandering creatures so they do not cross walls or props.</summary>
public static class MoveProbe
{
    public static bool CanOccupy(Node3D node, Shape3D shape, Vector3 center)
    {
        if (node == null || !node.IsInsideTree()) return true;
        var world = node.GetWorld3D();
        if (world == null) return true;
        var query = new PhysicsShapeQueryParameters3D
        {
            Shape = shape,
            Transform = new Transform3D(Basis.Identity, center),
            CollisionMask = uint.MaxValue,
        };
        return world.DirectSpaceState.IntersectShape(query, 1).Count == 0;
    }
}
