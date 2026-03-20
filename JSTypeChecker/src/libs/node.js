/**
 * Base class for all AST nodes.
 */
export class Node {
  accept(visitor, param) {
    throw new Error("accept() must be implemented by subclass");
  }
}
