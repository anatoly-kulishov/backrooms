using Godot;

namespace Backrooms.Game;

/// <summary>Submit survival results to the authenticated submit-run edge function.</summary>
public sealed partial class CloudSync : Node
{
    private static string Url => OS.GetEnvironment("BACKROOMS_SUPABASE_URL").Trim().TrimEnd('/');
    private static string ApiKey => OS.GetEnvironment("BACKROOMS_SUPABASE_ANON_KEY").Trim();
    private static string AccessToken => OS.GetEnvironment("BACKROOMS_SUPABASE_ACCESS_TOKEN").Trim();

    public static bool Configured => Url.Length > 0 && ApiKey.Length > 0 && AccessToken.Length > 0;

    public void SubmitSurvival(float seconds, int rooms, int chases)
    {
        if (!Configured) return;
        var http = new HttpRequest { Timeout = 10 };
        AddChild(http);
        var headers = new[]
        {
            "apikey: " + ApiKey,
            "Authorization: Bearer " + AccessToken,
            "Content-Type: application/json",
        };
        string payload = Json.Stringify(new Godot.Collections.Dictionary
        {
            { "levelId", "level0" },
            { "outcome", "caught" },
            { "difficulty", "normal" },
            { "version", 1 },
            { "seed", 42 },
            { "elapsed", seconds },
            { "rooms", rooms },
            { "chases", chases },
            { "escapes", 0 },
            { "captures", 1 },
            { "events", 0 },
            { "anomalies", 0 },
            { "distance", 0 },
            { "badges", new Godot.Collections.Array() },
            { "signals", new Godot.Collections.Array() },
            { "log", new Godot.Collections.Array() },
            { "phase", "explore" },
            { "sealed", false },
            { "radio", false },
            { "crt", false },
        });
        http.RequestCompleted += (result, code, _headers, _body) =>
        {
            if (result != (long)HttpRequest.Result.Success || code is < 200 or >= 300)
                GD.PushWarning($"Cloud submit failed: {result} {code}");
            http.QueueFree();
        };
        var error = http.Request(Url + "/functions/v1/submit-run", headers, HttpClient.Method.Post, payload);
        if (error == Error.Ok) return;
        GD.PushWarning($"Could not start cloud submission: {error}");
        http.QueueFree();
    }
}
