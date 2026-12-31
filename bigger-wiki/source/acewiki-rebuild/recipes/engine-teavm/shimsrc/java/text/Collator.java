package java.text;
import java.util.*;
/** Small page Collator (TeaVM has none): orders ignoring case first, then by case. Used only to sort word lists. */
public class Collator implements Comparator<Object> {
  public static final int PRIMARY = 0, SECONDARY = 1, TERTIARY = 2, IDENTICAL = 3;
  private int strength = TERTIARY;
  protected Collator() {}
  public static Collator getInstance() { return new Collator(); }
  public static Collator getInstance(Locale l) { return new Collator(); }
  public int compare(String a, String b) { int c = a.compareToIgnoreCase(b); return c != 0 || strength == PRIMARY ? c : a.compareTo(b); }
  public int compare(Object a, Object b) { return compare((String) a, (String) b); }
  public boolean equals(String a, String b) { return compare(a, b) == 0; }
  public void setStrength(int s) { strength = s; } public int getStrength() { return strength; }
}
