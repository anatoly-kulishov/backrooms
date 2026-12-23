using System.Collections.Generic;
using Godot;

namespace Backrooms.World;

/// <summary>
/// Authored-core survivor graffiti from src/level0/render/graffiti.ts.
/// Markers sit 12 mm off the active interior wall face.
/// </summary>
public static class GraffitiLayer
{
    private readonly record struct Mark(string Text, Vector3 Pos, float Yaw, float Size, string Color);

    public static void Build(Node parent)
    {
        var root = new Node3D { Name = "CoreGraffiti" };
        parent.AddChild(root);
        const float cell = Level0.Cell;
        const float half = cell / 2f;
        const float eps = 0.012f;
        float face = half - Level0.Wall - eps;
        float stubCenter = (cell + Level0.GateWidth) / 4f;
        float doorSegmentCenter = (half + Level0.Door / 2f) / 2f;
        float startReturnCenter = (Level0.Door / 2f + half - Level0.Wall) / 2f;
        float tapeReturnCenter = (Level0.NoclipWidth / 2f + half - Level0.Wall) / 2f;

        var marks = new List<Mark>
        {
            // West wall of the start room, clear of the silhouette window.
            new("M.E.G. RULE\nDO NOT RUN", new Vector3(-face, 1.62f, -1.60f), Mathf.Pi / 2f, 0.0030f, "#3b3125"),
            // East return of the wing chute threshold.
            new("ASYNC\nTHRESHOLD 04", new Vector3(4 * cell + 1.65f, 1.62f, face), Mathf.Pi, 0.0028f, "#40251f"),
            // West wall near the blue tape door.
            new("DAY 9", new Vector3(-face, 1.55f, 0.85f), Mathf.Pi / 2f, 0.0042f, "#40251f"),
            // South return of the start room doorway.
            new("IT HEARS\nYOUR STEPS", new Vector3(startReturnCenter, 1.72f, face), Mathf.Pi, 0.0030f, "#3b3125"),
            // East wall of cell (1,0), clear of the doorway.
            new("STAY LOW", new Vector3(cell * 1.5f - Level0.Wall - eps, 1.36f, cell * 0.4f), -Mathf.Pi / 2f, 0.0030f, "#402a22"),
            // North wall return of cell (2,0).
            new("ROOMS\nREPEAT", new Vector3(2 * cell + stubCenter - 0.08f, 1.86f, -face), 0f, 0.0027f, "#3b2b21"),
            // South wall return east of the blue tape doorway.
            new("BLUE TAPE\nIS A DOOR", new Vector3(tapeReturnCenter, 1.62f, -face), 0f, 0.0028f, "#28303d"),
            // Wing corridor beside the white door.
            new("WHITE DOOR\nTHREE TRUTHS", new Vector3(4 * cell + doorSegmentCenter, 1.62f, cell * 1.5f - Level0.Wall - eps), Mathf.Pi, 0.0030f, "#332d24"),
        };
        foreach (var mark in marks)
        {
            var label = new Label3D
            {
                Text = mark.Text,
                FontSize = 64,
                PixelSize = mark.Size,
                Position = mark.Pos,
                Rotation = new Vector3(0, mark.Yaw, 0),
                Modulate = new Color(mark.Color),
                OutlineSize = 0,
                Shaded = true,
                DoubleSided = false,
                AutowrapMode = TextServer.AutowrapMode.Off,
            };
            root.AddChild(label);
        }
    }
}
