<?php
declare(strict_types=1);
namespace Hunter\Integrations;

/** Thrown when an integration cannot run because credentials/nodes are not configured yet. */
class AwaitingCredentials extends IntegrationException {}
