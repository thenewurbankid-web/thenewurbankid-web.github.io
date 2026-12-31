// block: AceWiki in the page
// Page version of HermiT's InterruptFlag: same fields and methods, but no timer thread (a page has no threads to wait on).
// interrupt() still works; a time-out never fires. Swapped in at link time, the way APELocal is; HermiT is otherwise unchanged.
package org.semanticweb.HermiT.tableau;
import org.semanticweb.owlapi.reasoner.ReasonerInterruptedException;
import org.semanticweb.owlapi.reasoner.TimeOutException;
public final class InterruptFlag implements java.io.Serializable {
  private static final long serialVersionUID = -6983680374511847003L;
  protected enum InterruptType { INTERRUPTED, TIMEOUT }
  protected volatile InterruptType m_interruptType;
  // makes the flag; the time-out is ignored because the page never times out
  public InterruptFlag(long individualTaskTimeout) {}
  // throws if the task was stopped, and does nothing otherwise
  public void checkInterrupt() { InterruptType t = m_interruptType; if (t != null) { if (t == InterruptType.TIMEOUT) throw new TimeOutException(); throw new ReasonerInterruptedException(); } }
  // marks the running task as stopped
  public void interrupt() { m_interruptType = InterruptType.INTERRUPTED; }
  // clears the flag when a task starts
  public void startTask() { m_interruptType = null; }
  // clears the flag when a task ends
  public void endTask() { m_interruptType = null; }
  // does nothing, since there is no timer to shut down
  public void dispose() {}
}
