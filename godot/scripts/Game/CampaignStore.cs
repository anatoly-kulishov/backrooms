using System;
using System.Collections.Generic;
using System.Text.Json.Nodes;

namespace Backrooms.Game;

/// <summary>
/// Local-first campaign save merged with cloud state.
/// Mirrors the merge and collection rules in src/app/campaign/campaign.ts.
/// </summary>
public static class CampaignStore
{
    private const string Level = "level0";
    private const int GeneratorVersion = 1;

    private static readonly HashSet<string> CollectibleNotes = new()
    {
        "signalStop", "signalVoice", "signalScreen", "stainClue", "voiceReady", "screenHum",
        "roomChanged", "tuneMatched",
        "loreAsync", "loreMeg", "loreDiary", "loreTape", "loreAlmond",
        "loreVoiceLog", "loreAsyncMemo", "loreMegDirective",
    };

    private static readonly HashSet<string> CollectibleBadges = new()
    {
        "unseen", "explorer", "observer", "runner", "returned",
    };

    private static readonly HashSet<string> LoreIds = new()
    {
        "async-log", "meg-notice", "diary", "vhs-tape", "almond-water",
        "voice-log", "async-memo", "meg-directive",
    };

    private static JsonObject _data = Blank();

    public static void Load()
    {
        var raw = SaveData.CampaignJson;
        if (!string.IsNullOrWhiteSpace(raw))
        {
            try
            {
                if (JsonNode.Parse(raw) is JsonObject parsed)
                {
                    _data = Normalize(parsed);
                    return;
                }
            }
            catch
            {
                // An unreadable save starts from a blank envelope; the file is replaced on the next write.
            }
        }
        _data = Blank();
    }

    /// <summary>Serializable copy for cloud sync.</summary>
    public static JsonObject Snapshot() => (JsonObject)_data.DeepClone();

    /// <summary>Saved Level 0 checkpoint, or null when the run starts fresh.</summary>
    public static JsonObject Progress()
    {
        if (_data["progress"] is JsonObject progress && progress[Level] is JsonObject saved)
            return (JsonObject)saved.DeepClone();
        return null;
    }

    private static JsonObject Blank() => new()
    {
        ["version"] = 1,
        ["schemaVersion"] = 2,
        ["order"] = 2,
        ["unlocked"] = 0,
        ["progress"] = new JsonObject(),
        ["records"] = new JsonObject(),
        ["collection"] = new JsonObject(),
    };

    private static JsonObject Normalize(JsonObject source)
    {
        var data = Blank();
        data["unlocked"] = 0;
        if (TryNumber(source["resetAt"], out var reset) && reset >= 0)
            data["resetAt"] = (long)reset;
        if (source["progress"] is JsonObject progress && progress[Level] is JsonObject savedProgress
            && ValidProgress(savedProgress))
            ((JsonObject)data["progress"]!)[Level] = savedProgress.DeepClone();
        if (source["records"] is JsonObject records)
        {
            var target = (JsonObject)data["records"]!;
            foreach (var pair in records)
            {
                if (pair.Value is not JsonObject record || !ValidRecord(record)) continue;
                target[RecordKey(record)] = record.DeepClone();
            }
        }
        if (source["collection"] is JsonObject collection && collection[Level] is JsonObject savedCollection)
            ((JsonObject)data["collection"]!)[Level] = CleanCollection(savedCollection);
        return data;
    }

    /// <summary>Merge cloud state into local storage, keeping the newest progress and best records.</summary>
    public static void MergeRemote(JsonObject remote)
    {
        long localReset = TryNumber(_data["resetAt"], out var local) && local >= 0 ? (long)local : 0;
        long remoteReset = TryNumber(remote["resetAt"], out var remoteValue) && remoteValue >= 0 ? (long)remoteValue : 0;
        if (remoteReset > localReset)
        {
            _data = Blank();
            _data["resetAt"] = remoteReset;
        }
        long resetAt = Math.Max(
            TryNumber(_data["resetAt"], out var current) && current >= 0 ? (long)current : 0,
            remoteReset);
        bool remotePredatesReset = remoteReset < resetAt;

        var progress = _data["progress"] as JsonObject ?? new JsonObject();
        if (remote["progress"] is JsonObject remoteProgress)
        {
            foreach (var pair in remoteProgress)
            {
                if (pair.Key != Level || pair.Value is not JsonObject candidate || !ValidProgress(candidate)) continue;
                long updatedAt = TryNumber(candidate["updatedAt"], out var stamp) ? (long)stamp : 0;
                if (resetAt > 0 && updatedAt <= resetAt) continue;
                var existing = progress[Level] as JsonObject;
                long existingAt = existing != null && TryNumber(existing["updatedAt"], out var oldStamp) ? (long)oldStamp : -1;
                if (existing == null || updatedAt > existingAt) progress[Level] = candidate.DeepClone();
            }
        }
        _data["progress"] = progress;

        var records = _data["records"] as JsonObject ?? new JsonObject();
        if (!remotePredatesReset && remote["records"] is JsonObject remoteRecords)
        {
            foreach (var pair in remoteRecords)
            {
                if (pair.Value is not JsonObject candidate || !ValidRecord(candidate)) continue;
                string key = RecordKey(candidate);
                var existing = records[key] as JsonObject;
                double elapsed = Elapsed(candidate);
                double existingElapsed = existing != null ? Elapsed(existing) : double.MaxValue;
                if (existing == null || elapsed < existingElapsed) records[key] = candidate.DeepClone();
            }
        }
        _data["records"] = records;

        var collection = _data["collection"] as JsonObject ?? new JsonObject();
        if (!remotePredatesReset && remote["collection"] is JsonObject remoteCollection)
        {
            foreach (var pair in remoteCollection)
            {
                if (pair.Key != Level || pair.Value is not JsonObject incoming) continue;
                collection[Level] = MergeCollection(collection[Level] as JsonObject, incoming);
            }
        }
        _data["collection"] = collection;
        _data["unlocked"] = 0;
        if (resetAt > 0) _data["resetAt"] = resetAt;
        Save();
    }

    public static void RememberProgress(JsonObject progress)
    {
        if (!ValidProgress(progress)) return;
        var updated = (JsonObject)progress.DeepClone();
        updated["updatedAt"] = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        var progressMap = _data["progress"] as JsonObject ?? new JsonObject();
        progressMap[Level] = updated;
        _data["progress"] = progressMap;
        CollectFrom(updated);
        Save();
    }

    public static void RememberResult(JsonObject result)
    {
        if (string.Equals(StringValue(result["outcome"]), "escaped", StringComparison.Ordinal) && ValidRecord(result))
        {
            var records = _data["records"] as JsonObject ?? new JsonObject();
            string key = RecordKey(result);
            var existing = records[key] as JsonObject;
            if (existing == null || Elapsed(result) < Elapsed(existing)) records[key] = result.DeepClone();
            _data["records"] = records;
        }
        CollectFrom(result);
        Save();
    }

    private static JsonObject MergeCollection(JsonObject current, JsonObject incoming)
    {
        var notes = StringList(current?["notes"]);
        foreach (var note in StringList(incoming["notes"]))
        {
            if (CollectibleNotes.Contains(note) && !notes.Contains(note)) notes.Add(note);
        }
        var badges = StringList(current?["badges"]);
        foreach (var badge in StringList(incoming["badges"]))
        {
            if (CollectibleBadges.Contains(badge) && !badges.Contains(badge)) badges.Add(badge);
        }
        return new JsonObject { ["notes"] = ToArray(notes), ["badges"] = ToArray(badges) };
    }

    private static JsonObject CleanCollection(JsonObject source) => MergeCollection(null, source);

    private static void CollectFrom(JsonObject source)
    {
        var notes = new List<string>();
        if (source["log"] is JsonArray log)
        {
            foreach (var entry in log)
            {
                if (entry is not JsonObject item) continue;
                var note = StringValue(item["event"]);
                if (CollectibleNotes.Contains(note) && !notes.Contains(note)) notes.Add(note);
            }
        }
        var badges = new List<string>();
        if (source["badges"] is JsonArray earned)
        {
            foreach (var badge in earned)
            {
                var value = StringValue(badge);
                if (CollectibleBadges.Contains(value) && !badges.Contains(value)) badges.Add(value);
            }
        }
        if (notes.Count == 0 && badges.Count == 0) return;
        var incoming = new JsonObject();
        if (notes.Count > 0) incoming["notes"] = ToArray(notes);
        if (badges.Count > 0) incoming["badges"] = ToArray(badges);
        var collection = _data["collection"] as JsonObject ?? new JsonObject();
        collection[Level] = MergeCollection(collection[Level] as JsonObject, incoming);
        _data["collection"] = collection;
    }

    private static bool ValidProgress(JsonObject progress)
    {
        if (StringValue(progress["levelId"]) != Level) return false;
        if (!TryNumber(progress["version"], out var version) || version != GeneratorVersion) return false;
        if (!TryNumber(progress["seed"], out var seed) || seed < 0 || seed > 4294967295d) return false;
        if (progress["checkpoint"] is not JsonValue checkpoint || !checkpoint.TryGetValue<string>(out _)) return false;
        if (progress["lore"] is JsonArray lore)
        {
            foreach (var item in lore)
            {
                if (!LoreIds.Contains(StringValue(item))) return false;
            }
        }
        else if (progress["lore"] != null) return false;
        return TryNumber(progress["elapsed"], out var elapsed) && elapsed >= 0;
    }

    private static bool ValidRecord(JsonObject record)
    {
        if (StringValue(record["outcome"]) != "escaped") return false;
        if (StringValue(record["levelId"]) != Level) return false;
        if (!TryNumber(record["version"], out var version) || version != GeneratorVersion) return false;
        if (StringValue(record["difficulty"]) != "normal") return false;
        if (!TryNumber(record["seed"], out var seed) || seed < 0 || seed > 4294967295d) return false;
        return TryNumber(record["elapsed"], out var elapsed) && elapsed >= 0;
    }

    private static string RecordKey(JsonObject record) =>
        $"{GeneratorVersion}/{Level}/normal";

    private static double Elapsed(JsonObject record) =>
        TryNumber(record["elapsed"], out var value) ? value : double.MaxValue;

    private static string StringValue(JsonNode node) =>
        node is JsonValue value && value.TryGetValue<string>(out var text) ? text : "";

    private static bool TryNumber(JsonNode node, out double value)
    {
        if (node is JsonValue variant)
        {
            if (variant.TryGetValue<double>(out value)) return true;
            if (variant.TryGetValue<long>(out var longValue))
            {
                value = longValue;
                return true;
            }
            if (variant.TryGetValue<int>(out var intValue))
            {
                value = intValue;
                return true;
            }
        }
        value = 0;
        return false;
    }

    private static List<string> StringList(JsonNode node)
    {
        var list = new List<string>();
        if (node is not JsonArray array) return list;
        foreach (var item in array)
        {
            var text = StringValue(item);
            if (text.Length > 0 && !list.Contains(text)) list.Add(text);
        }
        return list;
    }

    private static JsonArray ToArray(IEnumerable<string> values)
    {
        var array = new JsonArray();
        foreach (var value in values) array.Add(value);
        return array;
    }

    private static void Save() => SaveData.SaveCampaign(_data.ToJsonString());
}
