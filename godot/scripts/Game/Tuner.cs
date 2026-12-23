namespace Backrooms.Game;

/// <summary>Port of src/level0/world/tuning.ts Tuner.</summary>
public sealed class Tuner
{
    public readonly record struct Station(float Frequency, string Symbol);

    private static readonly Station[] Stations =
    {
        new(88.3f, "○"),
        new(96.7f, "△"),
        new(103.1f, "□"),
    };

    private int _target = -1;
    private int _index = -1;

    public void Unlock(int seed, int station = -1)
    {
        _target = seed % Stations.Length;
        _index = station >= 0 && station < Stations.Length ? station : -1;
    }

    public void Reset()
    {
        _index = _target = -1;
    }

    public bool Unlocked => _target >= 0;
    public string Symbol => _target >= 0 ? Stations[_target].Symbol : "";
    public int StationIndex => _index;
    public Station? Dial => _index >= 0 && _index < Stations.Length ? Stations[_index] : null;
    public bool Matched => Unlocked && _index == _target;
    public bool CanTune => Unlocked && _index < Stations.Length - 1;

    /// <summary>Radio starts with static; after the last preset the next press switches it off.</summary>
    public bool Press(bool powered)
    {
        if (powered && CanTune)
        {
            _index++;
            return true;
        }
        _index = -1;
        return !powered;
    }
}
