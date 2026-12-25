using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using Godot;

namespace Backrooms.Game;

/// <summary>
/// Anonymous Supabase session, campaign progress sync, run-history queue and the public leaderboard.
/// Mirrors src/app/campaign/cloud.ts with the REST API directly instead of the JS SDK.
/// </summary>
public sealed partial class CloudSync : Node
{
    public sealed class LeaderboardRow
    {
        public string Name = "Anonymous";
        public float Elapsed;
        public long Seed;
    }

    private readonly record struct Response(HttpRequest.Result Result, long Code, string Body)
    {
        public bool Ok => Result == HttpRequest.Result.Success && Code is >= 200 and < 300;
        public bool TransportFailed => Result != HttpRequest.Result.Success;
    }

    private const string StoragePath = "user://backrooms_cloud.cfg";
    private static readonly string[] MergeHeaders = { "Prefer: resolution=merge-duplicates,return=minimal" };

    private static string Url => OS.GetEnvironment("BACKROOMS_SUPABASE_URL").Trim().TrimEnd('/');
    private static string ApiKey => OS.GetEnvironment("BACKROOMS_SUPABASE_ANON_KEY").Trim();
    private static string EnvAccessToken => OS.GetEnvironment("BACKROOMS_SUPABASE_ACCESS_TOKEN").Trim();

    public static bool BoardConfigured => Url.Length > 0 && ApiKey.Length > 0;
    public static bool Configured => BoardConfigured;

    public static string Status { get; private set; } = "disabled";
    public event Action OnStateChanged;

    private string _accessToken = "";
    private string _refreshToken = "";
    private string _userId = "";
    private long _expiresAt;
    private JsonArray _queue = new();
    private bool _loaded;
    private bool _syncing;
    private bool _syncAgain;
    private bool _pullStarted;
    private bool _lastTransportFailed;
    private int _autoRetries;
    private bool _retryStopped;
    private ulong _retryAt;

    public override void _Ready()
    {
        LoadStorage();
        if (!BoardConfigured) Status = "disabled";
        else if (Status == "disabled") Status = "idle";
    }

    public static string StatusLabel()
    {
        if (!BoardConfigured) return Loc.T("Cloud: local records only", "Облако: только локальные рекорды");
        return Status switch
        {
            "ready" => Loc.T("Cloud: synced", "Облако: синхронизировано"),
            "connecting" => Loc.T("Cloud: connecting...", "Облако: подключаемся..."),
            "offline" => Loc.T("Cloud: offline, saved locally", "Облако: нет сети, сохранено локально"),
            "error" => Loc.T("Cloud: sync failed, saved locally", "Облако: сбой синхронизации, сохранено локально"),
            _ => Loc.T("Cloud: not synced yet", "Облако: ещё не синхронизировано"),
        };
    }

    private static string GuestName(string userId)
    {
        var clean = (userId ?? "").Replace("-", "");
        return "Guest-" + (clean.Length >= 4 ? clean[..4] : clean);
    }

    private void LoadStorage()
    {
        if (_loaded) return;
        _loaded = true;
        using var cfg = new ConfigFile();
        if (cfg.Load(StoragePath) == Error.Ok)
        {
            _accessToken = cfg.GetValue("cloud", "access_token", "").ToString() ?? "";
            _refreshToken = cfg.GetValue("cloud", "refresh_token", "").ToString() ?? "";
            _userId = cfg.GetValue("cloud", "user_id", "").ToString() ?? "";
            _expiresAt = (long)cfg.GetValue("cloud", "expires_at", 0L);
            if (ParseArray(cfg.GetValue("cloud", "runs", "[]").ToString() ?? "[]") is { } queue)
                _queue = queue;
        }
        if (EnvAccessToken.Length > 0 && _accessToken.Length == 0)
        {
            _accessToken = EnvAccessToken;
            _expiresAt = DateTimeOffset.UtcNow.ToUnixTimeSeconds() + 3600;
        }
    }

    private void SaveStorage()
    {
        using var cfg = new ConfigFile();
        cfg.SetValue("cloud", "access_token", _accessToken);
        cfg.SetValue("cloud", "refresh_token", _refreshToken);
        cfg.SetValue("cloud", "user_id", _userId);
        cfg.SetValue("cloud", "expires_at", _expiresAt);
        cfg.SetValue("cloud", "runs", _queue.ToJsonString());
        var result = cfg.Save(StoragePath);
        if (result != Error.Ok) GD.PushWarning($"Could not save {StoragePath}: {result}");
    }

    private void SetStatus(string next)
    {
        if (Status == next) return;
        Status = next;
        OnStateChanged?.Invoke();
    }

    private Task<Response> RequestAsync(HttpClient.Method method, string path, string token, string body = null,
        string[] extraHeaders = null)
    {
        var completion = new TaskCompletionSource<Response>();
        var http = new HttpRequest { Timeout = 6 };
        AddChild(http);
        http.RequestCompleted += (result, code, _headers, payload) =>
        {
            if (result != (long)HttpRequest.Result.Success) _lastTransportFailed = true;
            if (GodotObject.IsInstanceValid(http)) http.QueueFree();
            completion.TrySetResult(new Response((HttpRequest.Result)result, code,
                payload != null ? Encoding.UTF8.GetString(payload) : ""));
        };
        var headers = new List<string> { "apikey: " + ApiKey };
        if (!string.IsNullOrEmpty(token)) headers.Add("Authorization: Bearer " + token);
        if (body != null) headers.Add("Content-Type: application/json");
        if (extraHeaders != null) headers.AddRange(extraHeaders);
        var error = http.Request(Url + path, headers.ToArray(), method, body);
        if (error != Error.Ok)
        {
            http.QueueFree();
            _lastTransportFailed = true;
            completion.TrySetResult(new Response(HttpRequest.Result.CantConnect, 0, ""));
        }
        return completion.Task;
    }

    private async Task<bool> EnsureSessionAsync()
    {
        long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        if (_accessToken.Length > 0 && _expiresAt > now + 60)
        {
            if (_userId.Length > 0) return true;
            var who = await RequestAsync(HttpClient.Method.Get, "/auth/v1/user", _accessToken, null);
            if (who.Ok)
            {
                var parsed = ParseObject(who.Body);
                var id = parsed != null ? StringValue(parsed["id"]) : "";
                if (id.Length > 0)
                {
                    _userId = id;
                    SaveStorage();
                    return true;
                }
            }
            _accessToken = "";
        }

        if (_refreshToken.Length > 0)
        {
            var body = new JsonObject { ["refresh_token"] = _refreshToken }.ToJsonString();
            var refreshed = await RequestAsync(HttpClient.Method.Post, "/auth/v1/token?grant_type=refresh_token", null, body);
            if (refreshed.Ok && ApplySession(refreshed.Body))
            {
                SaveStorage();
                return true;
            }
            _accessToken = _refreshToken = _userId = "";
            _expiresAt = 0;
        }

        var signup = await RequestAsync(HttpClient.Method.Post, "/auth/v1/signup", null,
            "{\"data\":{},\"gotrue_meta_security\":{}}");
        if (!signup.Ok || !ApplySession(signup.Body)) return false;
        SaveStorage();
        return true;
    }

    private bool ApplySession(string body)
    {
        var root = ParseObject(body);
        if (root == null) return false;
        var session = root["session"] as JsonObject ?? root;
        string access = StringValue(session["access_token"]);
        if (access.Length == 0) return false;
        string userId = "";
        if (session["user"] is JsonObject user) userId = StringValue(user["id"]);
        if (userId.Length == 0 && root["user"] is JsonObject rootUser) userId = StringValue(rootUser["id"]);
        if (userId.Length == 0) return false;
        long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        long expiresAt = now + 3600;
        if (TryLong(session["expires_at"], out var absolute)) expiresAt = absolute;
        else if (TryLong(session["expires_in"], out var relative)) expiresAt = now + relative;
        _accessToken = access;
        var refresh = StringValue(session["refresh_token"]);
        if (refresh.Length > 0) _refreshToken = refresh;
        _userId = userId;
        _expiresAt = expiresAt;
        return true;
    }

    private static void Require(Response response, string what)
    {
        if (response.Ok) return;
        throw new InvalidOperationException($"{what} failed: {(long)response.Result} {response.Code}");
    }

    private static bool MissingResetColumn(string body) =>
        !string.IsNullOrEmpty(body) && body.Contains("reset_at", StringComparison.OrdinalIgnoreCase)
        && (body.Contains("PGRST204", StringComparison.OrdinalIgnoreCase)
            || body.Contains("42703", StringComparison.OrdinalIgnoreCase)
            || body.Contains("column", StringComparison.OrdinalIgnoreCase)
            || body.Contains("schema cache", StringComparison.OrdinalIgnoreCase));

    private async Task PullAsync()
    {
        string uid = _userId;
        var state = await RequestAsync(HttpClient.Method.Get,
            $"/rest/v1/backrooms_campaign_state?select=unlocked,collection,reset_at&player_id=eq.{uid}",
            _accessToken);
        if (!state.Ok && MissingResetColumn(state.Body))
        {
            state = await RequestAsync(HttpClient.Method.Get,
                $"/rest/v1/backrooms_campaign_state?select=unlocked,collection&player_id=eq.{uid}",
                _accessToken);
        }
        Require(state, "campaign state");
        var progress = await RequestAsync(HttpClient.Method.Get,
            $"/rest/v1/backrooms_progress?select=level_id,payload,updated_at&player_id=eq.{uid}",
            _accessToken);
        Require(progress, "progress");
        var runs = await RequestAsync(HttpClient.Method.Get,
            $"/rest/v1/backrooms_runs?select=payload,created_at&player_id=eq.{uid}&outcome=eq.escaped&limit=200",
            _accessToken);
        Require(runs, "runs");
        var player = await RequestAsync(HttpClient.Method.Get,
            $"/rest/v1/backrooms_players?select=display_name&id=eq.{uid}",
            _accessToken);
        Require(player, "player");

        var remote = new JsonObject();
        long resetAt = 0;
        if (ParseArray(state.Body) is { Count: > 0 } stateRows && stateRows[0] is JsonObject stateRow)
        {
            if (TryLong(stateRow["unlocked"], out var unlocked)) remote["unlocked"] = unlocked;
            if (stateRow["collection"] is JsonObject collection) remote["collection"] = collection.DeepClone();
            if (DateTimeOffset.TryParse(StringValue(stateRow["reset_at"]), out var reset))
                resetAt = reset.ToUnixTimeMilliseconds();
        }
        if (resetAt > 0) remote["resetAt"] = resetAt;

        var progressMap = new JsonObject();
        if (ParseArray(progress.Body) is { } progressRows)
        {
            foreach (var row in progressRows)
            {
                if (row is not JsonObject item || StringValue(item["level_id"]) != "level0") continue;
                if (item["payload"] is not JsonObject payload) continue;
                long updatedAt = TryLong(payload["updatedAt"], out var stamp) ? stamp : 0;
                if (DateTimeOffset.TryParse(StringValue(item["updated_at"]), out var updated))
                    updatedAt = Math.Max(updatedAt, updated.ToUnixTimeMilliseconds());
                var copy = (JsonObject)payload.DeepClone();
                copy["updatedAt"] = updatedAt;
                progressMap["level0"] = copy;
            }
        }
        remote["progress"] = progressMap;

        var recordsMap = new JsonObject();
        if (ParseArray(runs.Body) is { } runRows)
        {
            foreach (var row in runRows)
            {
                if (row is not JsonObject item || item["payload"] is not JsonObject payload) continue;
                if (resetAt > 0 && DateTimeOffset.TryParse(StringValue(item["created_at"]), out var created)
                    && created.ToUnixTimeMilliseconds() <= resetAt) continue;
                long version = TryLong(payload["version"], out var value) ? value : 1;
                string key = $"{version}/{StringValue(payload["levelId"])}/{StringValue(payload["difficulty"])}";
                if (recordsMap[key] is JsonObject existing)
                {
                    double elapsed = TryDouble(payload["elapsed"], out var e) ? e : double.MaxValue;
                    double existingElapsed = TryDouble(existing["elapsed"], out var ee) ? ee : double.MaxValue;
                    if (elapsed >= existingElapsed) continue;
                }
                recordsMap[key] = payload.DeepClone();
            }
        }
        remote["records"] = recordsMap;

        if (ParseArray(player.Body) is { Count: > 0 } playerRows && playerRows[0] is JsonObject playerRow)
        {
            var remoteName = StringValue(playerRow["display_name"]).Trim();
            var localName = SaveData.PlayerName.Trim();
            if (remoteName.Length > 0 && !remoteName.StartsWith("Guest-", StringComparison.Ordinal)
                && (localName.Length == 0 || localName.StartsWith("Guest-", StringComparison.Ordinal)))
                SaveData.SetPlayerName(remoteName);
        }

        CampaignStore.MergeRemote(remote);
        OnStateChanged?.Invoke();
    }

    private async Task PushAsync()
    {
        var snapshot = CampaignStore.Snapshot();
        long unlocked = TryLong(snapshot["unlocked"], out var value) ? value : 0;
        string displayName = SaveData.PlayerName.Trim();
        if (displayName.Length == 0) displayName = GuestName(_userId);

        var playerBody = new JsonObject { ["id"] = _userId, ["display_name"] = displayName }.ToJsonString();
        var playerResponse = await RequestAsync(HttpClient.Method.Post,
            "/rest/v1/backrooms_players?on_conflict=id", _accessToken, playerBody, MergeHeaders);
        Require(playerResponse, "player");

        var stateRow = new JsonObject
        {
            ["player_id"] = _userId,
            ["unlocked"] = unlocked,
            ["collection"] = snapshot["collection"]?.DeepClone() ?? new JsonObject(),
            ["updated_at"] = DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture),
        };
        if (SnapshotResetAt(snapshot, out var resetAt))
            stateRow["reset_at"] = DateTimeOffset.FromUnixTimeMilliseconds(resetAt).UtcDateTime
                .ToString("o", CultureInfo.InvariantCulture);
        var stateResponse = await RequestAsync(HttpClient.Method.Post,
            "/rest/v1/backrooms_campaign_state?on_conflict=player_id", _accessToken, stateRow.ToJsonString(), MergeHeaders);
        if (!stateResponse.Ok && MissingResetColumn(stateResponse.Body))
        {
            stateRow.Remove("reset_at");
            stateResponse = await RequestAsync(HttpClient.Method.Post,
                "/rest/v1/backrooms_campaign_state?on_conflict=player_id", _accessToken, stateRow.ToJsonString(), MergeHeaders);
        }
        Require(stateResponse, "campaign state");

        var levels = new List<string>();
        var rows = new JsonArray();
        if (snapshot["progress"] is JsonObject progressMap)
        {
            foreach (var pair in progressMap)
            {
                if (pair.Key != "level0" || pair.Value is not JsonObject progress) continue;
                long version = TryLong(progress["version"], out var v) ? v : 1;
                long seed = TryLong(progress["seed"], out var s) ? s : 0;
                double elapsed = TryDouble(progress["elapsed"], out var e) ? e : 0;
                long updatedAt = TryLong(progress["updatedAt"], out var u)
                    ? u
                    : DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                rows.Add(new JsonObject
                {
                    ["player_id"] = _userId,
                    ["level_id"] = pair.Key,
                    ["generator_version"] = version,
                    ["seed"] = seed,
                    ["checkpoint"] = StringValue(progress["checkpoint"]),
                    ["elapsed"] = elapsed,
                    ["payload"] = progress.DeepClone(),
                    ["updated_at"] = DateTimeOffset.FromUnixTimeMilliseconds(updatedAt).UtcDateTime
                        .ToString("o", CultureInfo.InvariantCulture),
                });
                levels.Add(pair.Key);
            }
        }
        if (rows.Count > 0)
        {
            var progressResponse = await RequestAsync(HttpClient.Method.Post,
                "/rest/v1/backrooms_progress?on_conflict=player_id,level_id", _accessToken,
                rows.ToJsonString(), MergeHeaders);
            Require(progressResponse, "progress");
        }
        string cleanupPath = levels.Count > 0
            ? $"/rest/v1/backrooms_progress?player_id=eq.{_userId}&level_id=not.in.({string.Join(",", levels)})"
            : $"/rest/v1/backrooms_progress?player_id=eq.{_userId}";
        var cleanup = await RequestAsync(HttpClient.Method.Delete, cleanupPath, _accessToken);
        Require(cleanup, "progress cleanup");
    }

    private static bool SnapshotResetAt(JsonObject snapshot, out long resetAt)
    {
        resetAt = 0;
        if (!TryLong(snapshot["resetAt"], out var value) || value <= 0) return false;
        resetAt = value;
        return true;
    }

    private static string RunKey(JsonObject run)
    {
        long version = TryLong(run["version"], out var v) ? v : 0;
        long seed = TryLong(run["seed"], out var s) ? s : 0;
        double elapsed = TryDouble(run["elapsed"], out var e) ? e : 0;
        return $"{version}/{StringValue(run["levelId"])}/{seed}/{elapsed.ToString("F3", CultureInfo.InvariantCulture)}/{StringValue(run["difficulty"])}";
    }

    public void QueueRun(JsonObject run)
    {
        if (!Configured || run == null) return;
        LoadStorage();
        string key = RunKey(run);
        foreach (var item in _queue)
        {
            if (item is JsonObject existing && RunKey(existing) == key) return;
        }
        if (_queue.Count >= 32) return;
        _queue.Add(run.DeepClone());
        SaveStorage();
        ScheduleSync(1.2);
    }

    public void QueueSurvival(float seconds, int rooms, int chases, int escapes, int anomalies)
    {
        var badges = new JsonArray();
        foreach (var badge in SurvivalRules.Badges(seconds, rooms, escapes, anomalies)) badges.Add(badge);
        QueueRun(new JsonObject
        {
            ["levelId"] = "level0",
            ["outcome"] = "caught",
            ["difficulty"] = "normal",
            ["version"] = 1,
            ["seed"] = 42,
            ["elapsed"] = Math.Max(0f, seconds),
            ["rooms"] = rooms,
            ["chases"] = chases,
            ["escapes"] = escapes,
            ["captures"] = 1,
            ["events"] = 0,
            ["anomalies"] = anomalies,
            ["distance"] = 0,
            ["badges"] = badges,
            ["signals"] = new JsonArray(),
            ["log"] = new JsonArray(),
            ["phase"] = "explore",
            ["sealed"] = false,
            ["radio"] = false,
            ["crt"] = false,
            ["survival"] = true,
        });
    }

    private async Task FlushQueueAsync()
    {
        if (_queue.Count == 0) return;
        int index = 0;
        for (; index < _queue.Count; index++)
        {
            if (_queue[index] is not JsonObject run) continue;
            var response = await RequestAsync(HttpClient.Method.Post, "/functions/v1/submit-run",
                _accessToken, run.ToJsonString());
            if (!response.Ok) break;
        }
        if (index == 0 && _queue.Count == 0) return;
        var remaining = new JsonArray();
        for (int i = index; i < _queue.Count; i++)
            remaining.Add(_queue[i]?.DeepClone());
        _queue = remaining;
        SaveStorage();
    }

    public async void Sync(bool force = false)
    {
        if (!Configured)
        {
            SetStatus("disabled");
            return;
        }
        if (!force && (_retryStopped || Time.GetTicksMsec() < _retryAt)) return;
        if (force)
        {
            _autoRetries = 0;
            _retryStopped = false;
            _retryAt = 0;
        }
        if (_syncing)
        {
            _syncAgain = true;
            return;
        }
        LoadStorage();
        _syncing = true;
        _lastTransportFailed = false;
        SetStatus("connecting");
        try
        {
            if (!await EnsureSessionAsync()) throw new InvalidOperationException("anonymous sign-in failed");
            if (!_pullStarted)
            {
                await PullAsync();
                _pullStarted = true;
            }
            await PushAsync();
            await FlushQueueAsync();
            SetStatus("ready");
            _autoRetries = 0;
            _retryStopped = false;
            _retryAt = 0;
        }
        catch (Exception error)
        {
            GD.PushWarning($"Cloud sync unavailable: {error.Message}");
            SetStatus(_lastTransportFailed ? "offline" : "error");
            if (_autoRetries < 2)
            {
                double delay = Math.Min(15.0 * Math.Pow(2, _autoRetries), 30.0);
                _autoRetries++;
                _retryAt = Time.GetTicksMsec() + (ulong)(delay * 1000);
                ScheduleSync(delay);
            }
            else
            {
                _retryStopped = true;
                _retryAt = 0;
            }
        }
        finally
        {
            _syncing = false;
            if (_syncAgain)
            {
                _syncAgain = false;
                ScheduleSync(0.5);
            }
        }
    }

    public async void ScheduleSync(double delay = 1.2)
    {
        if (!Configured || !IsInsideTree()) return;
        await ToSignal(GetTree().CreateTimer(delay), SceneTreeTimer.SignalName.Timeout);
        if (GodotObject.IsInstanceValid(this)) Sync();
    }

    /// <summary>Load the top 10 verified Level 0 runs. The view is readable with the anon key.</summary>
    public void FetchLeaderboard(Action<List<LeaderboardRow>> done)
    {
        if (!BoardConfigured)
        {
            done?.Invoke(null);
            return;
        }
        var http = new HttpRequest { Timeout = 6 };
        AddChild(http);
        var headers = new[]
        {
            "apikey: " + ApiKey,
            "Authorization: Bearer " + ApiKey,
        };
        http.RequestCompleted += (result, code, _headers, body) =>
        {
            http.QueueFree();
            if (result != (long)HttpRequest.Result.Success || code is < 200 or >= 300)
            {
                GD.PushWarning($"Leaderboard fetch failed: {result} {code}");
                done?.Invoke(null);
                return;
            }
            var rows = new List<LeaderboardRow>();
            var parsed = Json.ParseString(Encoding.UTF8.GetString(body));
            if (parsed.VariantType == Variant.Type.Array)
            {
                foreach (var item in parsed.AsGodotArray())
                {
                    if (item.VariantType != Variant.Type.Dictionary) continue;
                    var dict = item.AsGodotDictionary();
                    rows.Add(new LeaderboardRow
                    {
                        Name = dict.TryGetValue("display_name", out var name) ? name.AsString() : "Anonymous",
                        Elapsed = dict.TryGetValue("elapsed", out var elapsed) ? (float)elapsed.AsDouble() : 0f,
                        Seed = dict.TryGetValue("seed", out var seed) ? seed.AsInt64() : 0,
                    });
                }
            }
            done?.Invoke(rows);
        };
        string query = "/rest/v1/backrooms_leaderboard_entries?select=display_name,elapsed,seed"
            + "&level_id=eq.level0&generator_version=eq.1&order=elapsed.asc&limit=10";
        var error = http.Request(Url + query, headers, HttpClient.Method.Get);
        if (error != Error.Ok)
        {
            GD.PushWarning($"Could not start leaderboard fetch: {error}");
            http.QueueFree();
            done?.Invoke(null);
        }
    }

    private static JsonObject ParseObject(string body)
    {
        if (string.IsNullOrWhiteSpace(body)) return null;
        try { return JsonNode.Parse(body) as JsonObject; }
        catch { return null; }
    }

    private static JsonArray ParseArray(string body)
    {
        if (string.IsNullOrWhiteSpace(body)) return null;
        try { return JsonNode.Parse(body) as JsonArray; }
        catch { return null; }
    }

    private static string StringValue(JsonNode node) =>
        node is JsonValue value && value.TryGetValue<string>(out var text) ? text : "";

    private static bool TryLong(JsonNode node, out long value)
    {
        if (node is JsonValue variant)
        {
            if (variant.TryGetValue<long>(out value)) return true;
            if (variant.TryGetValue<int>(out var intValue))
            {
                value = intValue;
                return true;
            }
            if (variant.TryGetValue<double>(out var doubleValue))
            {
                value = (long)doubleValue;
                return true;
            }
        }
        value = 0;
        return false;
    }

    private static bool TryDouble(JsonNode node, out double value)
    {
        if (node is JsonValue variant)
        {
            if (variant.TryGetValue<double>(out value)) return true;
            if (variant.TryGetValue<long>(out var longValue))
            {
                value = longValue;
                return true;
            }
        }
        value = 0;
        return false;
    }
}
