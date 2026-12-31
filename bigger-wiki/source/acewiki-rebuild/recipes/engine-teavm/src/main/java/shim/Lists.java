package shim;
import java.util.*;
/** ArrayList.addAll as the JDK does it: copy the other collection first, so a list can be added to itself. */
public class Lists {
  public static boolean addAll(List<Object> self, Collection<?> c) {
    Object[] a = c.toArray();
    return self.addAll(self.size(), Arrays.asList(a));
  }
}
