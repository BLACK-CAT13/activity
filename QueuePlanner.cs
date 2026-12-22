using System;
using System.Collections.Generic;
using System.Linq;

// Work on copies so an invalid plan never leaves a half-edited queue.
internal static class QueuePlanner
{
    public static GameRule[] Fit(GameRule[] source, int begin, int budget, int defaultMinutes)
    {
        if (begin < 0 || begin >= source.Length || defaultMinutes < 1 || defaultMinutes > 1440)
            throw new ArgumentException("No upcoming games to plan.");
        var result = source.Select(g => g.Copy()).ToArray();
        var future = result.Skip(begin).ToArray();
        int locked = future.Where(g => g.DurationLocked).Sum(g => g.Minutes > 0 ? g.Minutes : defaultMinutes);
        var editable = future.Where(g => !g.DurationLocked).ToArray();
        if (editable.Length == 0) throw new ArgumentException("Unlock at least one upcoming game.");
        if (budget < locked + editable.Length || budget > locked + 1440 * editable.Length)
            throw new ArgumentException("Choose a total within the available duration range.");
        int each = Math.DivRem(budget - locked, editable.Length, out int extra);
        for (int i = 0; i < editable.Length; i++)
            editable[i].Minutes = each + (i < extra ? 1 : 0);
        return result;
    }

    public static void Test(List<string> report)
    {
        var source = new[] {
            new GameRule { Minutes = 1 }, new GameRule { Minutes = 17 },
            new GameRule { Minutes = 0, DurationLocked = true }, new GameRule { Minutes = 99 },
            new GameRule { Minutes = 42 }, new GameRule { Minutes = 7, DurationLocked = true }
        };
        var fit = Fit(source, 2, 42, 20);
        if (!fit.Select(x => x.Minutes).SequenceEqual(new[] { 1, 17, 0, 8, 7, 7 }) || source[3].Minutes != 99)
            throw new Exception("Budget changed past, active, locked or source entries.");
        foreach (var budget in new[] { int.MinValue, 28, 2908, int.MaxValue }) {
            try { Fit(source, 2, budget, 20); }
            catch (ArgumentException) { continue; }
            throw new Exception("Accepted infeasible budget.");
        }
        report.Add("PASS queue budget, remainder, bounds and lock preservation");
    }
}
