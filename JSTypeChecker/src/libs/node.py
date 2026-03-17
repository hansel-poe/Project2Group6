from abc import ABC, abstractmethod


class Node(ABC):
    """Base class for all AST nodes."""

    @abstractmethod
    def accept(self, visitor, param):
        """Accept a visitor with an optional parameter."""
        pass
